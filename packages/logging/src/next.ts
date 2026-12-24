import {
  context as otelContext,
  SpanStatusCode,
  trace,
  type Context,
} from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import {
  AlwaysOnSampler,
  BasicTracerProvider,
  type ReadableSpan,
  type Span,
  type SpanProcessor,
} from "@opentelemetry/sdk-trace-base";

import { isRefusal } from "./describe-error";
import { currentLogLine, logError } from "./index";
import { LogLine } from "./log-line";
import {
  developmentSink,
  jsonSink,
  type LogRecord,
  type LogSink,
} from "./sink";
import { state } from "./state";

const REQUEST_SPAN = "BaseServer.handleRequest";

/** Gets a request's finished line, or undefined when it wrote none. */
export type RequestObserver = (record: LogRecord | undefined) => void;

/**
 * Called as each request starts, while its own async context is current, so
 * work that outlives the response can be announced to the host in time.
 * Undefined: not interested in this request.
 */
export type ObserveRequest = (request: {
  method: string | undefined;
}) => RequestObserver | undefined;

type OpenRequest = {
  line: LogLine;
  spanIds: string[];
  /** The line as written, once it is. */
  record?: LogRecord;
  observer?: RequestObserver | undefined;
};

/**
 * Turns Next's own request span into a log line, for every page and Route
 * Handler. Next starts one `BaseServer.handleRequest` span per request and
 * runs the handler inside it, on Vercel and in `next start` alike.
 */
export class RequestLineProcessor implements SpanProcessor {
  private readonly requests = new Map<string, OpenRequest>();
  /** Which open request a span belongs to, by span id. */
  private readonly owners = new Map<string, OpenRequest>();

  constructor(private readonly observe?: ObserveRequest) {}

  onStart(span: Span, parentContext: Context): void {
    const { spanId } = span.spanContext();
    const parentId = trace.getSpanContext(parentContext)?.spanId;
    const owner =
      parentId === undefined ? undefined : this.owners.get(parentId);
    if (owner !== undefined) {
      this.own(owner, spanId);
      return;
    }
    if (span.attributes["next.span_type"] !== REQUEST_SPAN) return;
    const line = new LogLine("HttpRequest", (record) => {
      request.record = record;
      state.sink(record);
    });
    const request: OpenRequest = { line, spanIds: [] };
    const method = text(span.attributes["http.method"]);
    line.setId("method", method);
    // The dev server's own assets and hot reload.
    if (/^\/(?:_next|__next)/.test(text(span.attributes["http.target"]) ?? ""))
      line.discard();
    else
      guarded(() => {
        request.observer = this.observe?.({ method });
      });
    this.requests.set(spanId, request);
    this.own(request, spanId);
  }

  onEnd(span: ReadableSpan): void {
    const { spanId } = span.spanContext();
    const request = this.requests.get(spanId);
    if (request === undefined) return;
    this.requests.delete(spanId);
    const { line } = request;
    const status = span.attributes["http.status_code"];
    const route =
      text(span.attributes["next.route"]) ??
      text(span.attributes["http.route"]);
    line.setId("route", route);
    if (span.attributes["next.rsc"] === true) line.set("isRsc", true);
    const thrown =
      status === undefined && span.status.code === SpanStatusCode.ERROR;
    const statusCode = typeof status === "number" ? status : undefined;
    line.set("statusCode", thrown ? 500 : statusCode);
    if (thrown || (statusCode ?? 0) >= 500) line.fail(undefined);
    // `proxy.ts` runs as a request of its own, before the one it lets in.
    if (route === undefined) line.discard();
    try {
      line.finish();
    } finally {
      // Even when the sink throws: the host may be waiting for the observer.
      for (const id of request.spanIds) {
        this.owners.delete(id);
        state.spans.delete(id);
      }
      guarded(() => request.observer?.(request.record));
    }
  }

  forceFlush(): Promise<void> {
    return Promise.resolve();
  }

  shutdown(): Promise<void> {
    return Promise.resolve();
  }

  private own(request: OpenRequest, spanId: string): void {
    request.spanIds.push(spanId);
    this.owners.set(spanId, request);
    state.spans.set(spanId, request.line);
  }
}

/** An observer that throws must not fail the request it observes. */
function guarded(call: () => void): void {
  try {
    call();
  } catch (error) {
    logError("A request observer failed", error);
  }
}

function text(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function defaultSink(service: string): LogSink {
  if (process.env["NODE_ENV"] !== "production") return developmentSink;
  const region = process.env["VERCEL_REGION"];
  const commit = process.env["VERCEL_GIT_COMMIT_SHA"];
  return jsonSink({
    service,
    environment: process.env["VERCEL_ENV"] ?? "local",
    ...(region ? { region } : {}),
    ...(commit ? { release: commit.slice(0, 8) } : {}),
  });
}

/**
 * Call once from `register()` in `instrumentation.ts`. `sink` replaces the
 * console, which Vercel Logs reads; `observeRequest` reads each request's
 * line beside it.
 */
export function registerLogging(options: {
  service: string;
  sink?: LogSink;
  observeRequest?: ObserveRequest;
}): void {
  state.sink = options.sink ?? defaultSink(options.service);
  otelContext.setGlobalContextManager(
    new AsyncLocalStorageContextManager().enable(),
  );
  trace.setGlobalTracerProvider(
    new BasicTracerProvider({
      // Every request is logged, whatever a caller's trace header asks for.
      sampler: new AlwaysOnSampler(),
      spanProcessors: [new RequestLineProcessor(options.observeRequest)],
    }),
  );
  // Observes only: Node still exits as it would without this.
  process.on("uncaughtExceptionMonitor", (error) => {
    logError("Uncaught exception", error);
  });
}

/**
 * `onRequestError` of `instrumentation.ts`: an error a page, layout, Server
 * Action, proxy or Route Handler did not catch. Next hands it over while the
 * request is open, or just after a streamed page has closed.
 */
export function onRequestError(
  error: unknown,
  _request: unknown,
  context: { routePath: string; routeType: string },
): void {
  const line = currentLogLine();
  if (line === undefined)
    logError("Request failed after it was logged", error, {
      route: context.routePath,
      routeType: context.routeType,
    });
  // A page reading its API meets a refusal as an error, and may redirect or
  // answer 404 for it. The status decides.
  else if (isRefusal(error)) line.suspect(error);
  else line.setId("failedIn", context.routeType).fail(error);
}
