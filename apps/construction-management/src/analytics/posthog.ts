import { logWarning } from "@repo/logging";

import type { AnalyticsEvent } from "./events";

/** The project stays on PostHog's US cloud (ADR CM-0081 §9). */
const POSTHOG_INGEST_ORIGIN = "https://us.i.posthog.com";
const POSTHOG_API_ORIGIN = "https://us.posthog.com";

const SEND_TIMEOUT_MS = 3_000;

function env(name: string): string | null {
  const value = process.env[name]?.trim();
  return value == null || value === "" ? null : value;
}

/** What deleting needs: a personal API key, which is a secret. */
export type PostHogAdmin = { projectId: string; apiKey: string };

export function postHogAdmin(): PostHogAdmin | null {
  const projectId = env("POSTHOG_PROJECT_ID");
  const apiKey = env("POSTHOG_PERSONAL_API_KEY");
  return projectId == null || apiKey == null ? null : { projectId, apiKey };
}

/**
 * The project's token, or null when analytics is off. The browser gets it, so
 * only a `phc_` token passes, never a personal key put here by mistake. It
 * also needs what deleting needs: nothing is collected that could not be
 * deleted (ADR CM-0081 §8).
 */
export function postHogToken(): string | null {
  const token = env("POSTHOG_PROJECT_TOKEN");
  if (token == null) return null;
  return token.startsWith("phc_") && postHogAdmin() != null ? token : null;
}

/** Says once, at startup, that a token is set but cannot be used. */
export function warnWhenHalfSet(): void {
  if (env("POSTHOG_PROJECT_TOKEN") != null && postHogToken() == null)
    logWarning(
      "Analytics is off: it needs a phc_ POSTHOG_PROJECT_TOKEN, POSTHOG_PROJECT_ID and POSTHOG_PERSONAL_API_KEY",
    );
}

/** The deployed commit, as the logs write it. */
export function release(): string {
  return process.env["VERCEL_GIT_COMMIT_SHA"]?.slice(0, 8) ?? "local";
}

/** The body PostHog takes for one event. */
export function eventBody(token: string, event: AnalyticsEvent, at: Date) {
  return {
    api_key: token,
    event: event.name,
    distinct_id: event.userId,
    timestamp: at.toISOString(),
    properties: {
      ...event.properties,
      ...(event.company == null ? {} : { company_id: event.company.id }),
      ...(event.company?.role == null ? {} : { role: event.company.role }),
      release: release(),
      // The address is our server's, not the User's.
      $geoip_disable: true,
    },
  };
}

/** One event, once: never retried, and never thrown (ADR CM-0081 §3). */
export async function sendEvent(
  token: string,
  event: AnalyticsEvent,
  at: Date,
): Promise<void> {
  try {
    const response = await fetch(`${POSTHOG_INGEST_ORIGIN}/i/v0/e/`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(eventBody(token, event, at)),
      cache: "no-store",
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    });
    if (!response.ok)
      throw new Error(`PostHog answered ${String(response.status)}.`);
  } catch (error) {
    logWarning("PostHog did not take an event", error, { event: event.name });
  }
}

async function callApi(
  admin: PostHogAdmin,
  path: string,
  body: unknown,
  signal: AbortSignal,
): Promise<unknown> {
  const response = await fetch(
    `${POSTHOG_API_ORIGIN}/api/projects/${encodeURIComponent(admin.projectId)}/${path}/`,
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${admin.apiKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
      cache: "no-store",
      signal,
    },
  );
  if (!response.ok)
    throw new Error(`PostHog answered ${String(response.status)} to ${path}.`);
  return response.json();
}

/**
 * Deletes the User's PostHog person and events. PostHog reports a person it
 * could not delete in a 202, so that is an error here; one it does not know
 * is done already.
 */
export async function deletePerson(
  admin: PostHogAdmin,
  userId: string,
  signal: AbortSignal,
): Promise<void> {
  const body = (await callApi(
    admin,
    "persons/bulk_delete",
    { distinct_ids: [userId], delete_events: true },
    signal,
  )) as { deletion_errors?: { step?: unknown }[] } | null;
  const failed = (body?.deletion_errors ?? []).filter(
    // The person is deleted; only PostHog's own activity log is not written.
    (error) => error.step !== "log_activity",
  );
  if (failed.length > 0) throw new Error("PostHog did not delete the person.");
}

/**
 * Asks PostHog to delete every event with the Company's id. PostHog reviews
 * each request, then deletes in its weekly batch. The same `submissionId`
 * again adds no second request.
 */
export async function requestCompanyEventsDeletion(
  admin: PostHogAdmin,
  input: { companyId: string; submissionId: string },
  signal: AbortSignal,
): Promise<void> {
  // It goes into the query as text.
  if (!/^[\w-]{1,64}$/.test(input.companyId))
    throw new Error("That is not a Company's id.");
  await callApi(
    admin,
    "data_deletion_requests",
    {
      query: `SELECT uuid FROM events WHERE properties.company_id = '${input.companyId}'`,
      submission_id: input.submissionId,
    },
    signal,
  );
}
