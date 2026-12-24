import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { AnalyticsEvent } from "./events";
import {
  deletePerson,
  eventBody,
  postHogAdmin,
  postHogToken,
  requestCompanyEventsDeletion,
  sendEvent,
} from "./posthog";

const ADMIN = { projectId: "42", apiKey: "phx_test" };
const EVENT: AnalyticsEvent = {
  name: "approval_decided",
  userId: "user-1",
  company: { id: "company-1", role: "owner" },
  properties: { document: "purchase_order", decision: "approved", bulk: false },
};

const fetched = vi.fn<typeof fetch>();

function answer(status: number, body: unknown = {}) {
  fetched.mockResolvedValueOnce(Response.json(body, { status }));
}

function sentBody(): unknown {
  return JSON.parse(fetched.mock.lastCall?.[1]?.body as string);
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetched);
  vi.stubEnv("POSTHOG_PROJECT_TOKEN", "phc_test");
  vi.stubEnv("POSTHOG_PROJECT_ID", ADMIN.projectId);
  vi.stubEnv("POSTHOG_PERSONAL_API_KEY", ADMIN.apiKey);
});
afterEach(() => {
  fetched.mockReset();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("the settings", () => {
  it("collect nothing unless it could also be deleted", () => {
    expect(postHogToken()).toBe("phc_test");
    vi.stubEnv("POSTHOG_PERSONAL_API_KEY", "");
    expect(postHogToken()).toBeNull();
    expect(postHogAdmin()).toBeNull();
  });

  it("never hand the browser a personal key", () => {
    vi.stubEnv("POSTHOG_PROJECT_TOKEN", "phx_pasted_by_mistake");
    expect(postHogToken()).toBeNull();
  });

  it("still delete when only the token is unset", () => {
    vi.stubEnv("POSTHOG_PROJECT_TOKEN", "");
    expect(postHogToken()).toBeNull();
    expect(postHogAdmin()).toEqual(ADMIN);
  });
});

describe("an event", () => {
  it("has the User, the Company, the role, the release and its own words", () => {
    vi.stubEnv("VERCEL_GIT_COMMIT_SHA", "0123456789abcdef");
    const at = new Date("2026-12-24T10:00:00.000Z");
    expect(eventBody("phc_test", EVENT, at)).toEqual({
      api_key: "phc_test",
      event: "approval_decided",
      distinct_id: "user-1",
      timestamp: "2026-12-24T10:00:00.000Z",
      properties: {
        document: "purchase_order",
        decision: "approved",
        bulk: false,
        company_id: "company-1",
        role: "owner",
        release: "01234567",
        $geoip_disable: true,
      },
    });
  });

  it("is lost, not thrown or sent again, when PostHog is down", async () => {
    fetched.mockRejectedValueOnce(new Error("connect ETIMEDOUT"));
    await expect(
      sendEvent("phc_test", EVENT, new Date()),
    ).resolves.toBeUndefined();
    answer(503);
    await expect(
      sendEvent("phc_test", EVENT, new Date()),
    ).resolves.toBeUndefined();
    expect(fetched).toHaveBeenCalledTimes(2);
  });
});

describe("a deletion", () => {
  const signal = new AbortController().signal;

  it("removes the person with their events", async () => {
    answer(202, { persons_found: 1, deletion_errors: [] });
    await deletePerson(ADMIN, "user-1", signal);
    expect(fetched.mock.lastCall?.[0]).toBe(
      "https://us.posthog.com/api/projects/42/persons/bulk_delete/",
    );
    expect(fetched.mock.lastCall?.[1]?.headers).toMatchObject({
      authorization: "Bearer phx_test",
    });
    expect(sentBody()).toEqual({
      distinct_ids: ["user-1"],
      delete_events: true,
    });
  });

  it("fails, to be tried again, when PostHog left something", async () => {
    answer(202, { deletion_errors: [{ step: "delete_events" }] });
    await expect(deletePerson(ADMIN, "user-1", signal)).rejects.toThrow(
      "did not delete",
    );
    answer(202, { deletion_errors: [{ step: "log_activity" }] });
    await expect(
      deletePerson(ADMIN, "user-1", signal),
    ).resolves.toBeUndefined();
    answer(403);
    await expect(deletePerson(ADMIN, "user-1", signal)).rejects.toThrow("403");
  });

  it("asks once for a Company's events, by its id", async () => {
    answer(201);
    await requestCompanyEventsDeletion(
      ADMIN,
      { companyId: "Company_1-a", submissionId: "submission-1" },
      signal,
    );
    expect(sentBody()).toEqual({
      query:
        "SELECT uuid FROM events WHERE properties.company_id = 'Company_1-a'",
      submission_id: "submission-1",
    });
  });

  it("never puts anything but an id into the query", async () => {
    await expect(
      requestCompanyEventsDeletion(
        ADMIN,
        { companyId: "x' OR '1'='1", submissionId: "submission-1" },
        signal,
      ),
    ).rejects.toThrow("not a Company's id");
    expect(fetched).not.toHaveBeenCalled();
  });
});
