import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  currentLogLine,
  logError,
  logFailure,
  trackCall,
  withLogLine,
} from "./index";
import { flatten, type LogRecord } from "./sink";
import { state } from "./state";

const STUDENT_ID = "0193b7a2-6c1e-7f00-8a11-2b3c4d5e6f70";
const USER_ID = "aB3dE6gH9jK2mN5pQ8sT1vW4yZ7bC0dF";

let records: LogRecord[] = [];
const original = state.sink;

beforeEach(() => {
  records = [];
  state.sink = (record) => {
    records.push(record);
  };
});
afterEach(() => {
  state.sink = original;
});

function only(): LogRecord {
  const [record, ...others] = records;
  expect(others).toEqual([]);
  if (record === undefined) throw new Error("Nothing was logged.");
  return record;
}

describe("withLogLine", () => {
  it("writes one line when the work ends", async () => {
    await withLogLine("QueueJob", (line) => {
      line.setId("jobType", "push").set("attempt", 1);
      currentLogLine()?.increment("sent").increment("sent", 2);
      return Promise.resolve();
    });
    expect(only()).toMatchObject({
      level: "info",
      fields: {
        logLine: "QueueJob",
        outcome: "succeeded",
        jobType: "push",
        attempt: 1,
        sent: 3,
      },
    });
    expect(only().fields["durationMs"]).toBeTypeOf("number");
  });

  it("fails the line and throws on when the work throws", async () => {
    const error = new Error("No database");
    await expect(
      withLogLine("QueueJob", () => Promise.reject(error)),
    ).rejects.toBe(error);
    expect(only()).toMatchObject({
      level: "error",
      error,
      fields: { outcome: "failed" },
    });
    expect(flatten(only())).toMatchObject({
      errorType: "Error",
      errorMessage: "No database",
    });
  });

  it("writes nothing for a discarded line, unless it failed", async () => {
    await withLogLine("Poll", (line) => {
      line.discard();
      return Promise.resolve();
    });
    expect(records).toEqual([]);
    await withLogLine("Poll", (line) => {
      line.discard();
      return Promise.reject(new Error("x"));
    }).catch(() => undefined);
    expect(records).toHaveLength(1);
  });

  it("names the unit of work it ran inside", async () => {
    await withLogLine("Cron", () =>
      withLogLine("QueueJob", () => Promise.resolve()),
    );
    expect(records[0]?.fields["parentTraceId"]).toBe(
      records[1]?.fields["traceId"],
    );
  });

  it("is not current before, after or beside its work", async () => {
    expect(currentLogLine()).toBeUndefined();
    let late: Promise<unknown> = Promise.resolve();
    await Promise.all([
      withLogLine("A", async (line) => {
        await Promise.resolve();
        expect(currentLogLine()).toBe(line);
        late = new Promise((resolve) => setTimeout(resolve, 5)).then(() =>
          currentLogLine(),
        );
      }),
      withLogLine("B", async (line) => {
        await Promise.resolve();
        expect(currentLogLine()).toBe(line);
      }),
    ]);
    expect(await late).toBeUndefined();
  });
});

describe("what gets onto a line", () => {
  it("copies ids and list sizes from a request, and nothing else", async () => {
    await withLogLine("Test", (line) => {
      line.copyIds({
        studentId: STUDENT_ID,
        ownerId: USER_ID,
        slips: [{ id: STUDENT_ID }, { id: STUDENT_ID }],
        type: "purchase-order",
        name: "Asha Rao",
        phone: "+919876543210",
        voterId: "ABC1234567",
        type_: "x",
        amount: 25000,
        dateOfBirth: "2019-04-01",
        father: { name: "Ravi", userId: USER_ID },
      });
      return Promise.resolve();
    });
    const { logLine, outcome, durationMs, traceId, ...copied } = only().fields;
    expect([logLine, outcome, typeof durationMs, typeof traceId]).toEqual([
      "Test",
      "succeeded",
      "number",
      "string",
    ]);
    expect(copied).toEqual({
      studentId: STUDENT_ID,
      ownerId: USER_ID,
      slipsCount: 2,
      type: "purchase-order",
    });
  });

  it("never logs a value that is not an id through setId", async () => {
    await withLogLine("Test", (line) => {
      line.setId("teacherId", "Asha Rao").setId("other", "a@b.test");
      return Promise.resolve();
    });
    expect(only().fields).toMatchObject({
      teacherId: "[not an id]",
      other: "[not an id]",
    });
  });

  it("names the caller by id only", async () => {
    await withLogLine("Test", (line) => {
      line.setCaller({
        userId: USER_ID,
        workspaceId: null,
        role: "owner",
        impersonated: true,
        sharesUsageData: false,
      });
      return Promise.resolve();
    });
    expect(only().fields).toMatchObject({
      callerUserId: USER_ID,
      callerRole: "owner",
      callerImpersonated: true,
      callerUsageDataOff: true,
    });
  });
});

describe("logError and logFailure", () => {
  it("writes its own record and counts on the open line", async () => {
    await withLogLine("Test", () => {
      logError("Email failed", new TypeError("fetch failed"), {
        studentId: STUDENT_ID,
        address: "12 Gandhi Road",
      });
      return Promise.resolve();
    });
    expect(records[0]).toMatchObject({
      level: "error",
      message: "Email failed",
      fields: { studentId: STUDENT_ID, address: "[not an id]" },
      context: { within: "Test" },
    });
    expect(records[1]?.fields).toMatchObject({
      outcome: "succeeded",
      errorLogCount: 1,
      lastErrorType: "TypeError",
    });
    expect(records[0]?.context?.["traceId"]).toBe(
      records[1]?.fields["traceId"],
    );
  });

  it("puts a request's failure on its line, or on its own outside one", async () => {
    const error = new Error("boom");
    await withLogLine("Test", () => {
      logFailure(error);
      return Promise.resolve();
    });
    expect(only()).toMatchObject({ level: "error", error });
    logFailure(error);
    expect(records[1]).toMatchObject({ message: "Request failed", error });
  });
});

describe("trackCall", () => {
  it("counts and times calls, and counts the ones that fail", async () => {
    await withLogLine("Test", async () => {
      await trackCall("resend", () => Promise.resolve(1));
      await trackCall("resend", () => Promise.reject(new Error("x"))).catch(
        () => undefined,
      );
    });
    expect(only().fields).toMatchObject({
      resendCallCount: 2,
      resendFailureCount: 1,
    });
    expect(only().fields["resendCallMs"]).toBeTypeOf("number");
  });
});
