import { randomUUID } from "node:crypto";

import { cut } from "./redact";
import type { LogFields, LogSink, LogValue } from "./sink";

const MAX_FIELDS = 100;
/** Ids, codes and enum values: nothing a person typed fits this. */
const TOKEN = /^[\w.:/[\]-]{1,300}$/;
/** Our ids: a UUID, or Better Auth's 32 letters and digits. */
const RECORD_ID =
  /^(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[a-z0-9]{32})$/i;

/** `value` when it is id-shaped; a marker, never the value, when it is not. */
export function token(value: string): string {
  return TOKEN.test(value) ? value : "[not an id]";
}

export type Caller = {
  userId: string | null;
  workspaceId: string | null;
  role: string | null;
  impersonated?: boolean;
  /** False when the User turned Share usage data off (ADR CM-0081). */
  sharesUsageData?: boolean;
};

/**
 * One canonical log line (ADR-0057): the fields of one unit of work, written
 * once when it ends. Text goes in only through `setText`, so a reviewer sees
 * every place a name or an email could get in.
 */
export class LogLine {
  readonly name: string;
  readonly traceId = randomUUID();
  private readonly fields = new Map<string, LogValue>();
  private readonly startedAt = performance.now();
  private error: unknown;
  private failed = false;
  private discarded = false;
  private closed = false;

  constructor(
    name: string,
    private readonly write: LogSink,
  ) {
    this.name = name;
  }

  get isOpen(): boolean {
    return !this.closed;
  }

  /** A count, amount, flag or time. Null and undefined add nothing. */
  set(key: string, value: number | boolean | Date | null | undefined): this {
    if (value == null) return this;
    return this.put(key, value instanceof Date ? value.toISOString() : value);
  }

  /** An id, code or enum value. Anything else is replaced by a marker. */
  setId(key: string, value: string | null | undefined): this {
    return value == null ? this : this.put(key, token(value));
  }

  /**
   * Free text, cut at 1000 characters. Never a name, email, mobile, address
   * or anything else a person typed about a person.
   */
  setText(key: string, text: string | null | undefined): this {
    return text == null ? this : this.put(key, cut(text));
  }

  increment(key: string, by = 1): this {
    const current = this.fields.get(key);
    return this.put(key, (typeof current === "number" ? current : 0) + by);
  }

  setCaller(caller: Caller): this {
    if (caller.userId == null) return this;
    this.setId("callerUserId", caller.userId);
    this.setId("callerWorkspaceId", caller.workspaceId);
    this.setId("callerRole", caller.role);
    if (caller.impersonated === true) this.set("callerImpersonated", true);
    if (caller.sharesUsageData === false) this.set("callerUsageDataOff", true);
    return this;
  }

  /**
   * The ids in a validated request, and how many items its lists hold. No
   * other field is copied: requests carry names, mobiles, addresses and
   * wages. A field already set is kept.
   */
  copyIds(request: unknown): this {
    if (typeof request !== "object" || request === null) return this;
    for (const [key, value] of Object.entries(request)) {
      if (Array.isArray(value)) {
        const name = `${key}Count`;
        if (!this.fields.has(name)) this.put(name, value.length);
      } else if (
        typeof value === "string" &&
        !this.fields.has(key) &&
        (/(?:^id|Id)$/.test(key)
          ? RECORD_ID.test(value)
          : // `[type]` and `[report]` in a route, which its pattern hides.
            (key === "type" || key === "report") && /^[\w-]{1,40}$/.test(value))
      )
        this.put(key, value);
    }
    return this;
  }

  /** An error the code caught, logged and carried on from. */
  recordError(error: unknown): this {
    this.increment("errorLogCount");
    return this.setId(
      "lastErrorType",
      error instanceof Error ? error.name : typeof error,
    );
  }

  /** The error that ended the work. The first one is kept. */
  fail(error: unknown): this {
    this.failed = true;
    this.error ??= error;
    return this;
  }

  /** The error to show if the work turns out to have failed. */
  suspect(error: unknown): this {
    this.error ??= error;
    return this;
  }

  /** Writes nothing: a poll that found no work, say. */
  discard(): this {
    this.discarded = true;
    return this;
  }

  /** The fields that place another record in this unit of work. */
  context(): LogFields {
    const context: LogFields = { traceId: this.traceId, within: this.name };
    for (const key of [
      "route",
      "jobType",
      "workspaceId",
      "callerWorkspaceId",
    ]) {
      const value = this.fields.get(key);
      if (value !== undefined) context[key] = value;
    }
    return context;
  }

  finish(): void {
    if (this.closed) return;
    this.closed = true;
    if (this.discarded && !this.failed) return;
    const durationMs = Math.round(performance.now() - this.startedAt);
    const outcome = this.failed ? "failed" : "succeeded";
    this.write({
      level: this.failed ? "error" : "info",
      message: this.summary(outcome, durationMs),
      fields: {
        logLine: this.name,
        outcome,
        durationMs,
        traceId: this.traceId,
        ...Object.fromEntries(this.fields),
      },
      ...(this.failed && this.error !== undefined ? { error: this.error } : {}),
    });
  }

  private summary(outcome: string, durationMs: number): string {
    const { method, route, statusCode } = Object.fromEntries(this.fields);
    const what =
      method === undefined
        ? `${this.name} ${outcome}`
        : `${String(method)} ${String(route ?? "(no route)")} ${String(statusCode ?? outcome)}`;
    return `${what} in ${String(durationMs)} ms`;
  }

  private put(key: string, value: LogValue): this {
    if (this.closed) return this;
    if (this.fields.has(key) || this.fields.size < MAX_FIELDS)
      this.fields.set(key, value);
    return this;
  }
}
