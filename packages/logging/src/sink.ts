/* eslint-disable no-console -- the one file that writes to the console */
import { describeError } from "./describe-error";

export type LogLevel = "info" | "warn" | "error";
export type LogValue = string | number | boolean;
export type LogFields = Record<string, LogValue>;

export type LogRecord = {
  level: LogLevel;
  message: string;
  /** What the code chose to log. */
  fields: LogFields;
  /** Where it happened: the trace, route and caller of the open line. */
  context?: LogFields;
  /** The thrown value itself, for a logger that takes error objects. */
  error?: unknown;
};

/**
 * Where records go. To move from Vercel Logs to another logger, write one of
 * these and pass it to `registerLogging`; no other code changes.
 */
export type LogSink = (record: LogRecord) => void;

const ERROR_FIELDS = {
  type: "errorType",
  code: "errorCode",
  message: "errorMessage",
  stack: "errorStack",
  digest: "errorDigest",
  causeType: "errorCauseType",
  causeCode: "errorCauseCode",
  causeMessage: "errorCauseMessage",
} as const;

/** A record as one flat object, so every field can be searched by name. */
export function flatten(record: LogRecord): Record<string, LogValue> {
  const flat: Record<string, LogValue> = {
    level: record.level,
    message: record.message,
    ...record.context,
    ...record.fields,
  };
  if (record.error !== undefined) {
    const description = describeError(record.error);
    for (const [key, name] of Object.entries(ERROR_FIELDS)) {
      const value = description[key as keyof typeof ERROR_FIELDS];
      if (value !== undefined) flat[name] = value;
    }
  }
  return flat;
}

/**
 * One JSON object per line on the console, which is what Vercel Logs
 * captures. The console method sets the level Vercel shows.
 */
export function jsonSink(base: LogFields = {}): LogSink {
  return (record) => {
    const line = JSON.stringify({ ...flatten(record), ...base });
    if (record.level === "info") console.log(line);
    else console[record.level](line);
  };
}

/** Readable output for development and tests, with the error as Node prints it. */
export const developmentSink: LogSink = ({ level, message, fields, error }) => {
  if (level === "info") {
    if (process.env["NODE_ENV"] === "test") return;
    console.log(message, JSON.stringify(fields));
    return;
  }
  console[level](
    message,
    ...(Object.keys(fields).length === 0 ? [] : [fields]),
    ...(error === undefined ? [] : [error]),
  );
};
