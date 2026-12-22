# Canonical log lines

## Context

Both apps (Whiteboard and Construction Management) logged with a few `console.error` calls. A failed request left a stack trace with no route, User or Workspace, an error the code caught and carried on from often left nothing, and an error in the browser was never seen by us. Vercel captures what a function writes to the console, one entry per line, so logs are only as useful as each line is on its own.

[loggingsucks.com](https://loggingsucks.com) argues for one wide, structured line per request (a canonical log line) in place of many small ones: everything known about the request is on the line that says how it ended.

We may move from Vercel Logs to a dedicated logging product.

## Decision

`packages/logging` (`@repo/logging`) does all logging, on the server and in the browser.

**One line per unit of work**, written once when it ends, with a `logLine` name:

| `logLine`       | One per                                             |
| --------------- | --------------------------------------------------- |
| `HttpRequest`   | page, Route Handler or Server Action request        |
| `QueueJob`      | job run by Construction Management's queue          |
| `StorePayslips` | payslip files stored after an approval has answered |
| `ClientError`   | error reported by a browser                         |

Every line has `level`, `message`, `service`, `environment`, `region` and `release`; the lines of work also have `outcome`, `durationMs` and `traceId`. An `HttpRequest` line adds `method`, `route` (the pattern, never the path or query), `statusCode`, `failureCode` (the `code` of ADR-0017), `callerUserId`, `callerWorkspaceId`, `callerRole`, the ids in the request, and counts and times of outside calls (`emailCallCount`, `razorpayCallMs`, …).

- **No route does anything to get its line.** Next.js opens an OpenTelemetry span for each request. `registerLogging`, called from each app's `instrumentation.ts`, turns that span into the line. Nothing is exported to an OpenTelemetry backend.
- **Levels.** Work that throws or answers 5xx is `failed`, at `error`. Everything else is `succeeded`, at `info`, a 4xx included: refusing a request is the app working, and `failureCode` says why. A page that meets such a refusal while rendering fails only if it answers 5xx. There is no sampling.
- **An error the code catches and carries on from** gets its own line through `logError` or `logWarning`, carrying the `traceId` of the work it happened in, and the work's line counts it (`errorLogCount`).
- **The browser** reports uncaught errors, unhandled rejections, what error boundaries catch, and API requests that got a 5xx or no answer. It posts them to `/api/client-errors` in the same app, at most 30 per page load and each failure once. A 4xx is left out because the server's line covers it, and so is a request cut off by leaving the page. An error class sets `expected` for what is a person's own choice, such as refusing the camera.
- **`/api/client-errors` is public**, as signed-out pages report too. It takes same-origin posts of up to 64 KB, 30 a minute per address and 300 a minute per server instance. Like `/api/auth/*`, it is not in the OpenAPI document (ADR-0012): it is not an API for others.

**Personal data stays out.** Students are often minors, and Construction Management holds wages and bank details. `set` takes numbers, flags and dates; `setId` replaces anything not shaped like an id; text goes in only through `setText`. From a request we copy ids and list counts, and no other field. Emails, long numbers, bearer tokens and the values in database errors are masked in error messages and stacks. A Zod failure logs the field path and issue code, never the value.

**One place to change the destination.** Everything ends in a `LogSink`, a function that takes a record. The default prints JSON to the console in production, and readable text in development. To move to another product, write a sink and pass it to `registerLogging({ service, sink })`.

ESLint refuses `console` in both apps' `app`, `src`, `lib` and `components`.

## Consequences

- A failure can be found by route, Workspace, User or `failureCode`, and a browser error by the page's pattern. A page that crashes while rendering is on the request's line with its real cause; the browser's line carries the same `errorDigest`.
- Next.js also prints its own `⨯` trace for an error a page or route does not catch. That text is outside our masking.
- We depend on the name and attributes of a Next.js span. If an upgrade changes them, `HttpRequest` lines stop. `packages/logging` tests what we do with the span, not that Next.js opens it, so after a Next.js upgrade check that a request still writes its line.
- `@opentelemetry/api`, `context-async-hooks` and `sdk-trace-base` are new dependencies. A later tracing product would register its exporter in the same place.
- Work that runs after the response (`after()`) needs `withLogLine`, as the request's line is already written.
- The limits on `/api/client-errors` are per server instance, not global. If the logs are ever flooded through it, put a firewall rule in front.
- Browser stacks point into minified files. Source maps are not uploaded anywhere.
