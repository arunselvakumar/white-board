import type { Instrumentation } from "next";

/** One canonical log line per request (ADR-0057). Next calls it at startup. */
export async function register(): Promise<void> {
  // Set by Next. The Edge runtime has no async context to log from.
  // eslint-disable-next-line turbo/no-undeclared-env-vars
  if (process.env["NEXT_RUNTIME"] !== "nodejs") return;
  const { registerLogging } = await import("@repo/logging/next");
  registerLogging({ service: "construction-management" });
}

/** Errors that no Route Handler, page or Server Action caught. */
export const onRequestError: Instrumentation.onRequestError = async (
  error,
  request,
  context,
) => {
  // eslint-disable-next-line turbo/no-undeclared-env-vars
  if (process.env["NEXT_RUNTIME"] !== "nodejs") return;
  const logging = await import("@repo/logging/next");
  logging.onRequestError(error, request, context);
};
