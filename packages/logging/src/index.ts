import { trace } from "@opentelemetry/api";

import { LogLine, token } from "./log-line";
import { cut, redact } from "./redact";
import type { LogFields, LogLevel } from "./sink";
import { state } from "./state";

export type { Caller, LogLine } from "./log-line";
export type { LogFields, LogRecord } from "./sink";

/**
 * The line of the request or job this code runs in. Undefined in tests, in
 * scripts, and once the line is written, so always `currentLogLine()?.`.
 */
export function currentLogLine(): LogLine | undefined {
  const span = trace.getActiveSpan();
  const line =
    state.work.getStore() ??
    (span && state.spans.get(span.spanContext().spanId));
  return line?.isOpen === true ? line : undefined;
}

/**
 * Runs `work` as its own unit of work with its own line: a queue job, or
 * what runs after the response. A request already has a line. The line
 * fails when `work` throws, and the error is thrown on.
 */
export async function withLogLine<T>(
  name: string,
  work: (line: LogLine) => Promise<T>,
): Promise<T> {
  const line = new LogLine(name, (record) => {
    state.sink(record);
  });
  // A job that a cron request runs, say.
  line.setId("parentTraceId", currentLogLine()?.traceId);
  return state.work.run(line, async () => {
    try {
      return await work(line);
    } catch (error) {
      line.fail(error);
      throw error;
    } finally {
      line.finish();
    }
  });
}

type Ids = Record<string, string | number | boolean | null | undefined>;

function log(
  level: LogLevel,
  message: string,
  error: unknown,
  ids: Ids = {},
): void {
  const line = currentLogLine();
  if (error !== undefined) line?.recordError(error);
  const fields: LogFields = {};
  for (const [key, value] of Object.entries(ids))
    if (value != null)
      fields[key] = typeof value === "string" ? token(value) : value;
  state.sink({
    level,
    // Ours are fixed text; a library's may not be.
    message: cut(redact(message)),
    fields,
    ...(line === undefined ? {} : { context: line.context() }),
    ...(error === undefined ? {} : { error }),
  });
}

/**
 * An error the code caught and carried on from: the work goes on, and the
 * open line counts it (`errorLogCount`). `message` is fixed text; what
 * differs between two calls goes in `ids`.
 */
export function logError(message: string, error: unknown, ids?: Ids): void {
  log("error", message, error, ids);
}

/** Something expected to fail now and then, with a fallback. */
export function logWarning(message: string, error?: unknown, ids?: Ids): void {
  log("warn", message, error, ids);
}

/**
 * The error that made a request answer 5xx. It goes on the request's own
 * line; outside a request it gets a line of its own.
 */
export function logFailure(error: unknown): void {
  const line = currentLogLine();
  if (line === undefined) logError("Request failed", error);
  else line.fail(error);
}

/**
 * Times a call to a service outside this process: `<client>CallCount`,
 * `<client>CallMs` and `<client>FailureCount` on the open line.
 */
export async function trackCall<T>(
  client: string,
  call: () => Promise<T>,
): Promise<T> {
  const startedAt = performance.now();
  try {
    return await call();
  } catch (error) {
    currentLogLine()?.increment(`${client}FailureCount`);
    throw error;
  } finally {
    currentLogLine()
      ?.increment(`${client}CallCount`)
      .increment(`${client}CallMs`, Math.round(performance.now() - startedAt));
  }
}
