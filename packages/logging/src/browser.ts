import type { ClientError } from "./client-error-model";
import { describeError, isRefusal } from "./describe-error";
import { cut } from "./redact";
import { routeTemplate } from "./route-template";

/** Where the browser posts its errors; each app has this Route Handler. */
export const CLIENT_ERRORS_PATH = "/api/client-errors";

const MAX_PER_PAGE_LOAD = 30;
const BATCH_SIZE = 10;
const FLUSH_DELAY_MS = 1000;

export type ClientErrorContext = {
  kind: ClientError["kind"];
  /** Fixed text naming the boundary or action that caught it. */
  source?: string;
  /** The API request that failed. */
  request?: {
    url: string;
    method?: string;
    /** Absent when no answer came. */
    statusCode?: number;
    requestId?: string | null;
  };
};

const reported = new WeakSet();
const seen = new Set<string>();
const waiting: ClientError[] = [];
let sent = 0;
/** From `pagehide` until the page is shown again. */
let leaving = false;
let timer: ReturnType<typeof setTimeout> | undefined;

/**
 * Not defects: a cancelled request, what a browser extension throws, and an
 * error marked `expected`, which an error class sets when it carries a
 * person's own choice, such as refusing the camera.
 */
function isNoise(error: unknown, stack: string | undefined): boolean {
  if (error instanceof Error) {
    if ("expected" in error && error.expected === true) return true;
    // The API's own line says why it refused.
    if (isRefusal(error)) return true;
    if (error.name === "AbortError" || error.name === "CancelledError")
      return true;
    if (error.message.startsWith("ResizeObserver loop")) return true;
    // `redirect()` and `notFound()` travel as errors.
    if (
      "digest" in error &&
      typeof error.digest === "string" &&
      error.digest.startsWith("NEXT_")
    )
      return true;
  }
  return /\b(?:chrome|moz|safari-web)-extension:\/\//.test(stack ?? "");
}

/** A request with no answer. Leaving a page cuts off the ones it has open. */
function isUnanswered({ kind, statusCode }: ClientError): boolean {
  return kind === "request" && statusCode === undefined;
}

function leave(): void {
  leaving = true;
  // Cut off as the page closed, just before this event.
  const kept = waiting.filter((report) => !isUnanswered(report));
  waiting.splice(0, waiting.length, ...kept);
  flush();
}

function flush(): void {
  clearTimeout(timer);
  timer = undefined;
  // Held until the phone is back online, or lost with the tab.
  if (!navigator.onLine) return;
  while (waiting.length > 0) {
    const body = JSON.stringify({ errors: waiting.splice(0, BATCH_SIZE) });
    const blob = new Blob([body], { type: "application/json" });
    // A beacon still leaves when the page is closing.
    if (navigator.sendBeacon(CLIENT_ERRORS_PATH, blob)) continue;
    void fetch(CLIENT_ERRORS_PATH, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => undefined);
  }
}

/**
 * Sends an error in the browser to the server's logs. Each error object is
 * sent once however many handlers see it, and the same failure once per page
 * load. Does nothing on the server, where Next hands errors to
 * `onRequestError`.
 */
export function reportClientError(
  error: unknown,
  context: ClientErrorContext,
): void {
  if (typeof window === "undefined") return;
  if (typeof error === "object" && error !== null) {
    if (reported.has(error)) return;
    reported.add(error);
  }
  const { type, code, message, stack, digest } = describeError(error);
  if (isNoise(error, stack)) return;
  const { request } = context;
  const report: ClientError = {
    kind: context.kind,
    page: routeTemplate(window.location.pathname),
    type: cut(type, 90),
    ...(code === undefined ? {} : { code }),
    ...(message === undefined ? {} : { message }),
    ...(stack === undefined ? {} : { stack: cut(stack, 5000) }),
    ...(digest === undefined ? {} : { digest }),
    ...(context.source === undefined ? {} : { source: context.source }),
    ...(request === undefined
      ? {}
      : {
          method: request.method ?? "GET",
          requestPath: routeTemplate(request.url),
        }),
    ...(request?.statusCode === undefined
      ? {}
      : { statusCode: request.statusCode }),
    ...(request?.requestId == null ? {} : { requestId: request.requestId }),
  };
  if (leaving && isUnanswered(report)) return;
  const signature = [
    report.kind,
    report.page,
    report.type,
    report.message,
    report.requestPath,
    report.statusCode,
  ].join("|");
  if (seen.has(signature) || sent >= MAX_PER_PAGE_LOAD) return;
  seen.add(signature);
  sent += 1;
  waiting.push(report);
  timer ??= setTimeout(flush, FLUSH_DELAY_MS);
}

function urlOf(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  return input instanceof URL ? input.href : input.url;
}

/**
 * An API request that failed: no answer, 5xx, or a body that could not be
 * read. A 4xx is left out, as the server logs why it refused.
 */
export function reportRequestError(
  error: unknown,
  request: {
    input: RequestInfo | URL;
    init?: RequestInit | undefined;
    response?: Response | undefined;
  },
): void {
  const { input, init, response } = request;
  reportClientError(error, {
    kind: "request",
    request: {
      url: urlOf(input),
      ...(init?.method === undefined ? {} : { method: init.method }),
      ...(response === undefined ? {} : { statusCode: response.status }),
      requestId: response?.headers.get("x-vercel-id") ?? null,
    },
  });
}

/** `fetch` that reports what failed, for requests outside `apiJson`. */
export async function reportingFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(input, init);
  } catch (error) {
    reportRequestError(error, { input, init });
    throw error;
  }
  if (response.status >= 500)
    reportRequestError(new Error(`HTTP ${String(response.status)}`), {
      input,
      init,
      response,
    });
  return response;
}

/** Call once from `instrumentation-client.ts`, before the app hydrates. */
export function installBrowserLogging(): void {
  window.addEventListener("error", (event) => {
    // "Script error." from another origin carries no error object.
    if (event.error != null)
      reportClientError(event.error, { kind: "uncaught" });
  });
  window.addEventListener("unhandledrejection", (event) => {
    reportClientError(event.reason, { kind: "unhandledRejection" });
  });
  window.addEventListener("online", flush);
  window.addEventListener("pagehide", leave);
  window.addEventListener("pageshow", () => {
    leaving = false;
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flush();
  });
}
