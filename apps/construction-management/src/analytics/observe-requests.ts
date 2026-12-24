import type { ObserveRequest } from "@repo/logging/next";
import { waitUntil } from "@vercel/functions";

import type { AnalyticsEvent } from "./events";
import { eventsOfRequest } from "./events-of-request";
import { postHogToken, sendEvent, warnWhenHalfSet } from "./posthog";

/**
 * Reads each request's finished log line and sends what it counts as (ADR
 * CM-0081 §3). Undefined when analytics is off.
 */
export function analyticsObserver(): ObserveRequest | undefined {
  warnWhenHalfSet();
  const token = postHogToken();
  if (token == null) return undefined;
  return observeWith({
    send: (event) => sendEvent(token, event, new Date()),
    waitUntil,
  });
}

/**
 * The line is finished as the request ends, when Vercel may freeze the
 * function. So it is asked to wait from the start of the request, not from the
 * end; the wait ends once the events are sent or have failed.
 */
export function observeWith(deps: {
  send: (event: AnalyticsEvent) => Promise<void>;
  waitUntil: (work: Promise<unknown>) => void;
}): ObserveRequest {
  return ({ method }) => {
    // Every event is a write.
    if (method !== "POST") return undefined;
    let done: () => void = () => undefined;
    deps.waitUntil(
      new Promise<void>((resolve) => {
        done = resolve;
      }),
    );
    return (record) => {
      let events: AnalyticsEvent[] = [];
      try {
        events = record === undefined ? [] : eventsOfRequest(record.fields);
      } finally {
        void Promise.allSettled(events.map((event) => deps.send(event))).then(
          done,
        );
      }
    };
  };
}
