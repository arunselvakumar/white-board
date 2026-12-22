import { currentLogLine } from "./index";
import { ClientErrorsModel, type ClientError } from "./client-error-model";
import type { Caller } from "./log-line";
import { token } from "./log-line";
import { cut, redact } from "./redact";
import { routeTemplate } from "./route-template";
import type { LogFields } from "./sink";
import { state } from "./state";

const MAX_BODY_BYTES = 64 * 1024;
const WINDOW_MS = 60_000;
const MAX_PER_ADDRESS = 30;
const MAX_PER_INSTANCE = 300;

/**
 * Signed-out pages report errors too, so the route is open. These limits, per
 * server instance, keep a script from filling the logs through it.
 */
function createLimiter(now: () => number = Date.now) {
  let windowStart = 0;
  let total = 0;
  let byAddress = new Map<string, number>();
  return (address: string): boolean => {
    if (now() - windowStart >= WINDOW_MS) {
      windowStart = now();
      total = 0;
      byAddress = new Map();
    }
    const count = (byAddress.get(address) ?? 0) + 1;
    if (count > MAX_PER_ADDRESS || total >= MAX_PER_INSTANCE) return false;
    byAddress.set(address, count);
    total += 1;
    return true;
  };
}

function empty(status: number): Response {
  return new Response(null, { status });
}

function callerFields(caller: Caller | null): LogFields {
  if (caller?.userId == null) return {};
  return {
    callerUserId: token(caller.userId),
    ...(caller.workspaceId == null
      ? {}
      : { callerWorkspaceId: token(caller.workspaceId) }),
    ...(caller.role == null ? {} : { callerRole: token(caller.role) }),
    ...(caller.impersonated === true ? { callerImpersonated: true } : {}),
  };
}

function write(error: ClientError, caller: LogFields): void {
  const page = routeTemplate(error.page);
  const fields: LogFields = {
    logLine: "ClientError",
    kind: error.kind,
    page,
    errorType: token(error.type),
    ...caller,
  };
  const texts: [string, string | undefined][] = [
    ["errorMessage", error.message],
    ["errorStack", error.stack],
  ];
  for (const [key, value] of texts)
    if (value !== undefined) fields[key] = cut(redact(value), 6000);
  const tokens: [string, string | undefined][] = [
    ["errorCode", error.code],
    ["errorDigest", error.digest],
    ["source", error.source],
    ["method", error.method],
    ["requestId", error.requestId],
  ];
  for (const [key, value] of tokens)
    if (value !== undefined) fields[key] = token(value);
  if (error.requestPath !== undefined)
    fields["requestPath"] = routeTemplate(error.requestPath);
  if (error.statusCode !== undefined) fields["statusCode"] = error.statusCode;
  state.sink({
    // A dropped connection is the phone's network, not a defect.
    level:
      error.kind === "request" && error.statusCode === undefined
        ? "warn"
        : "error",
    message: `Browser error on ${page}: ${token(error.type)}`,
    fields,
  });
}

/**
 * The Route Handler browsers post their errors to: one `ClientError` line
 * each, and no `HttpRequest` line for the post itself. Answers 204; 400 for
 * a body it cannot read, 403 from another site, 413 and 429 past the limits.
 */
export function clientErrorsHandler(options: {
  /** Who is signed in. A failure here never loses the error. */
  caller: () => Promise<Caller>;
  now?: () => number;
}): (request: Request) => Promise<Response> {
  const allow = createLimiter(options.now);
  return async (request) => {
    // Every browser we support sends it; a script on another site cannot
    // claim to be same-origin.
    if (request.headers.get("sec-fetch-site") !== "same-origin")
      return empty(403);
    const address =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
    if (!allow(address)) return empty(429);
    if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES)
      return empty(413);
    const body = await request.text();
    if (body.length > MAX_BODY_BYTES) return empty(413);
    let json: unknown;
    try {
      json = JSON.parse(body);
    } catch {
      return empty(400);
    }
    const parsed = ClientErrorsModel.safeParse(json);
    if (!parsed.success) return empty(400);
    const caller = callerFields(await options.caller().catch(() => null));
    for (const error of parsed.data.errors) write(error, caller);
    currentLogLine()?.discard();
    return empty(204);
  };
}
