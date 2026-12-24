import type { Instrumentation } from "next";

/**
 * One canonical log line per request (ADR-0057), read by product analytics
 * (ADR CM-0081). Next calls it at startup.
 */
export async function register(): Promise<void> {
  // Set by Next. The Edge runtime has no async context to log from.
  // eslint-disable-next-line turbo/no-undeclared-env-vars
  if (process.env["NEXT_RUNTIME"] !== "nodejs") return;
  const { registerLogging } = await import("@repo/logging/next");
  const { analyticsObserver } =
    await import("@/src/analytics/observe-requests");
  registerLogging({
    service: "construction-management",
    observeRequest: analyticsObserver(),
  });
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
