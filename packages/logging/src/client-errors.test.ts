import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { clientErrorsHandler } from "./client-errors";
import type { LogRecord } from "./sink";
import { state } from "./state";

const SIGNED_OUT = { userId: null, workspaceId: null, role: null };
const records: LogRecord[] = [];
const original = state.sink;

beforeEach(() => {
  records.length = 0;
  state.sink = (record) => {
    records.push(record);
  };
});
afterEach(() => {
  state.sink = original;
});

function post(body: unknown, headers: Record<string, string> = {}): Request {
  return new Request("https://app.test/api/client-errors", {
    method: "POST",
    headers: { "sec-fetch-site": "same-origin", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

const ERROR = { kind: "render", page: "/students", type: "TypeError" };

describe("clientErrorsHandler", () => {
  it("writes one line per error, with the caller", async () => {
    const handle = clientErrorsHandler({
      caller: () =>
        Promise.resolve({
          userId: "user_1",
          workspaceId: "ws_1",
          role: "owner",
        }),
    });
    const response = await handle(
      post({ errors: [ERROR, { ...ERROR, type: "RangeError" }] }),
    );
    expect(response.status).toBe(204);
    expect(records).toHaveLength(2);
    expect(records[0]).toMatchObject({
      level: "error",
      fields: {
        logLine: "ClientError",
        kind: "render",
        page: "/students",
        errorType: "TypeError",
        callerUserId: "user_1",
        callerWorkspaceId: "ws_1",
      },
    });
  });

  it("cleans what the browser claims before logging it", async () => {
    const handle = clientErrorsHandler({
      caller: () => Promise.resolve(SIGNED_OUT),
    });
    await handle(
      post({
        errors: [
          {
            ...ERROR,
            type: "Asha Rao",
            page: "/join/Zk3vQ8xT1mPq7LrW?x=1",
            message: "asha@example.com failed",
          },
        ],
      }),
    );
    expect(records[0]?.fields).toMatchObject({
      page: "/join/[id]",
      errorType: "[not an id]",
      errorMessage: "[email] failed",
    });
  });

  it("logs a dropped connection as a warning", async () => {
    const handle = clientErrorsHandler({
      caller: () => Promise.resolve(SIGNED_OUT),
    });
    await handle(
      post({ errors: [{ ...ERROR, kind: "request", requestPath: "/api/x" }] }),
    );
    expect(records[0]?.level).toBe("warn");
  });

  it("still logs when the Session cannot be read", async () => {
    const handle = clientErrorsHandler({
      caller: () => Promise.reject(new Error("No database")),
    });
    expect((await handle(post({ errors: [ERROR] }))).status).toBe(204);
    expect(records).toHaveLength(1);
  });

  it("refuses other sites and bodies it cannot read", async () => {
    const handle = clientErrorsHandler({
      caller: () => Promise.resolve(SIGNED_OUT),
    });
    const statuses = await Promise.all(
      [
        post({ errors: [ERROR] }, { "sec-fetch-site": "cross-site" }),
        post("not json"),
        post({ errors: [] }),
        post("x".repeat(70_000)),
      ].map(async (request) => (await handle(request)).status),
    );
    expect(statuses).toEqual([403, 400, 400, 413]);
    expect(records).toEqual([]);
  });

  it("limits one address, then lets it in again a minute later", async () => {
    let now = 0;
    const handle = clientErrorsHandler({
      caller: () => Promise.resolve(SIGNED_OUT),
      now: () => now,
    });
    const from = (address: string) =>
      handle(post({ errors: [ERROR] }, { "x-forwarded-for": address }));
    for (let index = 0; index < 30; index += 1) await from("1.1.1.1");
    expect((await from("1.1.1.1")).status).toBe(429);
    expect((await from("2.2.2.2")).status).toBe(204);
    now = 60_000;
    expect((await from("1.1.1.1")).status).toBe(204);
  });
});
