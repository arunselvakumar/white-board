import { context, SpanKind, trace } from "@opentelemetry/api";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { currentLogLine, logFailure } from "./index";
import { onRequestError, registerLogging } from "./next";
import type { LogRecord } from "./sink";
import { state } from "./state";

const records: LogRecord[] = [];
/** What `observeRequest` was told, in order. */
const observed: (string | LogRecord | undefined)[] = [];
let observerThrows = false;
let sinkThrows = false;

beforeAll(() => {
  registerLogging({
    service: "test",
    sink: (record) => {
      records.push(record);
      if (sinkThrows) throw new Error("sink");
    },
    observeRequest: ({ method }) => {
      observed.push(`started ${String(method)}`);
      return (record) => {
        observed.push(record);
        if (observerThrows) throw new Error("observer");
      };
    },
  });
});
beforeEach(() => {
  records.length = 0;
  observed.length = 0;
  observerThrows = false;
  sinkThrows = false;
});
afterAll(() => {
  trace.disable();
  context.disable();
});

/** A request as Next 16 traces one: the handler's span inside the request's. */
async function request(
  target: string,
  status: number | undefined,
  handler: () => Promise<void> = () => Promise.resolve(),
): Promise<void> {
  const tracer = trace.getTracer("next.js");
  await tracer.startActiveSpan(
    `POST ${target}`,
    {
      kind: SpanKind.SERVER,
      attributes: {
        "next.span_type": "BaseServer.handleRequest",
        "http.method": "POST",
        "http.target": target,
      },
    },
    async (span) => {
      await tracer.startActiveSpan("runHandler", async (inner) => {
        await handler();
        inner.end();
      });
      span.setAttribute("next.route", "/api/students/[id]");
      if (status !== undefined) span.setAttribute("http.status_code", status);
      span.end();
    },
  );
}

describe("a Next request", () => {
  it("writes one line with its route pattern, not its path", async () => {
    await request("/api/students/42?token=secret", 201, async () => {
      await Promise.resolve();
      currentLogLine()?.set("created", true);
    });
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      level: "info",
      message: expect.stringMatching(
        /^POST \/api\/students\/\[id\] 201 in \d+ ms$/,
      ) as string,
      fields: {
        logLine: "HttpRequest",
        method: "POST",
        route: "/api/students/[id]",
        statusCode: 201,
        outcome: "succeeded",
        created: true,
      },
    });
    expect(JSON.stringify(records)).not.toContain("secret");
  });

  it("tells the observer as it starts, then hands it the finished line", async () => {
    await request("/x", 201, () => {
      expect(observed).toEqual(["started POST"]);
      return Promise.resolve();
    });
    expect(observed).toEqual(["started POST", records[0]]);
  });

  it("hands the observer nothing for a request that writes no line", async () => {
    await request("/x", 200, () => {
      currentLogLine()?.discard();
      return Promise.resolve();
    });
    expect(observed).toEqual(["started POST", undefined]);
    observed.length = 0;
    await request("/_next/static/chunk.js", 200);
    expect(observed).toEqual([]);
  });

  it("tells the observer it ended even when the sink throws", async () => {
    sinkThrows = true;
    await request("/x", 201).catch(() => undefined);
    expect(observed).toEqual(["started POST", records[0]]);
    expect(state.spans.size).toBe(0);
  });

  it("is not failed by an observer that throws", async () => {
    observerThrows = true;
    await request("/x", 200);
    expect(records).toEqual([
      expect.objectContaining({ level: "info" }),
      expect.objectContaining({ message: "A request observer failed" }),
    ]);
  });

  it("succeeds on 4xx and fails on 5xx with the error a handler caught", async () => {
    await request("/x", 409);
    expect(records[0]).toMatchObject({ level: "info" });
    const error = new Error("No database");
    await request("/x", 500, () => {
      logFailure(error);
      return Promise.resolve();
    });
    expect(records[1]).toMatchObject({
      level: "error",
      error,
      fields: { outcome: "failed", statusCode: 500 },
    });
  });

  it("fails a page whose render threw after a 200 was sent", async () => {
    const error = new Error("render");
    await request("/x", 200, () => {
      onRequestError(error, {}, { routePath: "/x", routeType: "render" });
      return Promise.resolve();
    });
    expect(records[0]).toMatchObject({
      level: "error",
      error,
      fields: { statusCode: 200, outcome: "failed", failedIn: "render" },
    });
  });

  it("fails a page that met an API refusal only when it answers 5xx", async () => {
    const refusal = Object.assign(new Error("refused"), { status: 403 });
    const page = () => {
      onRequestError(refusal, {}, { routePath: "/x", routeType: "render" });
      return Promise.resolve();
    };
    await request("/x", 307, page);
    await request("/x", 500, page);
    expect(records[0]).toMatchObject({
      level: "info",
      fields: { statusCode: 307, outcome: "succeeded" },
    });
    expect(records[0]).not.toHaveProperty("error");
    expect(records[1]).toMatchObject({ level: "error", error: refusal });
  });

  it("keeps the lines of requests running together apart", async () => {
    await Promise.all(
      [1, 2, 3].map((n) =>
        request(`/r${String(n)}`, 200, async () => {
          await new Promise((resolve) => setTimeout(resolve, 6 - n));
          currentLogLine()?.set("n", n);
        }),
      ),
    );
    expect(records.map((record) => record.fields["n"]).sort()).toEqual([
      1, 2, 3,
    ]);
  });

  it("skips the proxy's own run, unless it failed", () => {
    const proxy = (status: number) => {
      trace.getTracer("next.js").startActiveSpan(
        "GET /x",
        {
          attributes: {
            "next.span_type": "BaseServer.handleRequest",
            "http.method": "GET",
            "http.target": "/x",
          },
        },
        (span) => {
          span.setAttribute("http.status_code", status);
          span.end();
        },
      );
    };
    proxy(200);
    expect(records).toEqual([]);
    proxy(500);
    expect(records).toHaveLength(1);
  });

  it("skips dev assets and forgets every span once written", async () => {
    await request("/_next/static/chunk.js", 200);
    expect(records).toEqual([]);
    expect(state.spans.size).toBe(0);
  });

  it("logs an error Next reports after the line was written", () => {
    onRequestError(
      new Error("late"),
      {},
      { routePath: "/x", routeType: "render" },
    );
    expect(records[0]).toMatchObject({
      message: "Request failed after it was logged",
      fields: { route: "/x", routeType: "render" },
    });
  });
});
