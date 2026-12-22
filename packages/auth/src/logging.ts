import {
  currentLogLine,
  logError,
  logFailure,
  logWarning,
} from "@repo/logging";
import type { BetterAuthOptions } from "better-auth";
import { isAPIError } from "better-auth/api";

import { AUTH_BASE_PATH } from "./urls";

/**
 * Better Auth's own messages, through our logger (ADR-0057). It passes
 * emails and whole Users as extra arguments, so of those only an Error is
 * kept.
 */
export const authLogger = {
  disableColors: true,
  level: "warn",
  log(level, message, ...details: unknown[]) {
    const error = details.find((detail) => detail instanceof Error);
    // Without one it is a refusal, such as a wrong password.
    if (level === "error" && error !== undefined)
      logError(`Better Auth: ${message}`, error);
    else logWarning(`Better Auth: ${message}`, error);
  },
} satisfies BetterAuthOptions["logger"];

/** What an auth endpoint threw. A refusal (4xx) is not a failure. */
export const authErrors = {
  onError(error: unknown) {
    if (!isAPIError(error) || error.statusCode >= 500) logFailure(error);
  },
} satisfies BetterAuthOptions["onAPIError"];

async function failureCode(response: Response): Promise<string | null> {
  // OAuth failures answer with a redirect to `?error=<code>`.
  const location = response.headers.get("location");
  if (location != null)
    return new URL(location, "http://auth.internal").searchParams.get("error");
  if (response.ok) return null;
  try {
    const body: unknown = await response.clone().json();
    return typeof body === "object" &&
      body !== null &&
      "code" in body &&
      typeof body.code === "string"
      ? body.code
      : null;
  } catch {
    return null;
  }
}

type Handler = (request: Request) => Promise<Response>;

/**
 * Names the auth endpoint on the request's log line, whose route is
 * `/api/auth/[...all]` for all of them, and why it refused.
 */
export function withAuthLogging<Methods extends Record<string, Handler>>(
  handlers: Methods,
  isKnownPath: (pathname: string) => boolean,
): Methods {
  return Object.fromEntries(
    Object.entries(handlers).map(([method, handler]) => [
      method,
      async (request: Request) => {
        const { pathname } = new URL(request.url);
        currentLogLine()?.setId(
          "authAction",
          isKnownPath(pathname)
            ? pathname.slice(AUTH_BASE_PATH.length)
            : "unknown",
        );
        const response = await handler(request);
        currentLogLine()?.setId("failureCode", await failureCode(response));
        return response;
      },
    ]),
  ) as Methods;
}
