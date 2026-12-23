import { cut, redact } from "./redact";

export type ErrorDescription = {
  type: string;
  code?: string;
  message?: string;
  stack?: string;
  /** Next's id for a server error the browser sees without its message. */
  digest?: string;
  causeType?: string;
  causeCode?: string;
  causeMessage?: string;
};

const MAX_STACK_FRAMES = 20;
const CODE = /^[\w.:-]{1,80}$/;

function property(error: object, key: string): unknown {
  return (error as Record<string, unknown>)[key];
}

function codeOf(error: object, key: string): string | undefined {
  const value = property(error, key);
  if (typeof value === "number") return String(value);
  return typeof value === "string" && CODE.test(value) ? value : undefined;
}

function typeOf(error: unknown): string {
  if (error instanceof Error) return error.name;
  if (error === null) return "null";
  return typeof error;
}

function messageOf(error: unknown): string | undefined {
  if (typeof error === "string") return cut(redact(error));
  if (!(error instanceof Error) || error.message === "") return undefined;
  // Prisma prints the whole call, values included, above its last line.
  if (error.name.startsWith("PrismaClient"))
    return cut(redact(error.message.trimEnd().split("\n").at(-1) ?? ""));
  // JSON.parse quotes the text it could not read.
  if (error.name === "SyntaxError")
    return `${error.message.split(/["'`]/)[0] ?? ""}[redacted]`;
  return cut(redact(error.message));
}

/** The frames only: the lines above them repeat the message, unredacted. */
function framesOf(error: Error): string | undefined {
  const frames = (error.stack ?? "")
    .split("\n")
    // V8 writes "    at fn (file)"; Safari and Firefox write "fn@file".
    .filter((line) => /^\s+at\s/.test(line) || /^[^\s]*@\S+:\d+/.test(line))
    .slice(0, MAX_STACK_FRAMES)
    .map((line) => line.trim().replace(/[?#][^\s:)]*/g, ""));
  return frames.length === 0 ? undefined : frames.join("\n");
}

/**
 * An API refusal (4xx) travelling as an error. The app refused as it should,
 * so it is not a failure.
 */
export function isRefusal(error: unknown): boolean {
  return (
    error instanceof Error &&
    "status" in error &&
    typeof error.status === "number" &&
    error.status >= 400 &&
    error.status < 500
  );
}

/** What a log line says about any thrown value, with personal data out. */
export function describeError(error: unknown): ErrorDescription {
  const description: ErrorDescription = { type: typeOf(error) };
  const message = messageOf(error);
  if (message !== undefined) description.message = message;
  if (typeof error !== "object" || error === null) return description;

  const code = codeOf(error, "code");
  if (code !== undefined) description.code = code;
  const digest = codeOf(error, "digest");
  if (digest !== undefined) description.digest = digest;
  if (!(error instanceof Error)) return description;

  const stack = framesOf(error);
  if (stack !== undefined) description.stack = stack;
  if (error.cause != null) {
    description.causeType = typeOf(error.cause);
    const causeMessage = messageOf(error.cause);
    if (causeMessage !== undefined) description.causeMessage = causeMessage;
    const causeCode =
      typeof error.cause === "object" ? codeOf(error.cause, "code") : undefined;
    if (causeCode !== undefined) description.causeCode = causeCode;
  }
  return description;
}
