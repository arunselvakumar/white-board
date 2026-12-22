import { AsyncLocalStorage } from "node:async_hooks";

import type { LogLine } from "./log-line";
import { developmentSink, jsonSink, type LogSink } from "./sink";

type LoggingState = {
  /** Lines opened by `withLogLine`. */
  work: AsyncLocalStorage<LogLine>;
  /** The request line of each open Next.js span, by span id. */
  spans: Map<string, LogLine>;
  sink: LogSink;
};

const KEY = Symbol.for("@repo/logging");
const holder = globalThis as typeof globalThis & { [KEY]?: LoggingState };

/**
 * Next bundles `instrumentation.ts` apart from the routes, so each has its
 * own copy of this module. They meet here.
 */
export const state: LoggingState = (holder[KEY] ??= {
  work: new AsyncLocalStorage<LogLine>(),
  spans: new Map<string, LogLine>(),
  sink: process.env["NODE_ENV"] === "production" ? jsonSink() : developmentSink,
});
