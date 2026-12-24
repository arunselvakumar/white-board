import type { CaptureResult } from "posthog-js/dist/module.slim.no-external";
import { describe, expect, it } from "vitest";

import { pageOf, UNKNOWN_PAGE } from "./app-pages";
import { cleanPageView } from "./clean-page-view";
import {
  employeeBand,
  projectBand,
  type PageViewSettings,
} from "./page-view-settings";

const ID = "0198c0de-0000-7000-8000-000000000001";
const ORIGIN = "https://app.example.test";

describe("pageOf", () => {
  it("gives a page's own pattern, never what is in the address", () => {
    expect(pageOf("/app")).toBe("/app");
    expect(pageOf(`/app/projects/${ID}/tasks`)).toBe(
      "/app/projects/[id]/tasks",
    );
    // A name typed in an id's place.
    expect(pageOf("/app/staff/employees/Alice")).toBe(
      "/app/staff/employees/[id]",
    );
  });

  it("prefers a page of that name to a record", () => {
    expect(pageOf("/app/projects/new")).toBe("/app/projects/new");
  });

  it("does not repeat an address that has no page", () => {
    expect(pageOf("/app/Alice")).toBe(UNKNOWN_PAGE);
    expect(pageOf(`/app/projects//tasks`)).toBe(UNKNOWN_PAGE);
    expect(pageOf("/join/secret-token")).toBe(UNKNOWN_PAGE);
  });
});

describe("cleanPageView", () => {
  const settings: PageViewSettings = {
    token: "phc_test",
    userId: "user-1",
    facts: {
      company_id: "company-1",
      role: "owner",
      release: "01234567",
      plan: "basic",
      company_created_month: "2026-12",
      company_employees: "1-10",
      company_projects: "2-5",
    },
  };

  function captured(over: Partial<CaptureResult> = {}): CaptureResult {
    return {
      uuid: "event-1",
      event: "$pageview",
      properties: {
        token: "phc_test",
        distinct_id: "someone-else",
        $session_id: "session-1",
        $browser: "Chrome",
        $pathname: `/app/projects/${ID}/tasks`,
        $current_url: `${ORIGIN}/app/projects/${ID}/tasks?q=Alice`,
        title: "Alice's tasks",
        $referrer: `${ORIGIN}/app/staff/employees?q=Alice`,
        $prev_pageview_pathname: "/app/staff/employees/Alice",
        $session_entry_url: `${ORIGIN}/app?q=Alice`,
        a_property_of_the_next_version: "Alice",
      },
      $set: { email: "alice@example.test" },
      $set_once: { $initial_current_url: `${ORIGIN}/app?q=Alice` },
      ...over,
    };
  }

  it("sends the page, the Company in bands and the browser, and nothing else", () => {
    const sent = cleanPageView(captured(), settings, ORIGIN);
    expect(sent).toEqual({
      uuid: "event-1",
      event: "$pageview",
      properties: {
        token: "phc_test",
        $session_id: "session-1",
        $browser: "Chrome",
        distinct_id: "user-1",
        company_id: "company-1",
        role: "owner",
        release: "01234567",
        plan: "basic",
        company_created_month: "2026-12",
        company_employees: "1-10",
        company_projects: "2-5",
        $pathname: "/app/projects/[id]/tasks",
        $current_url: `${ORIGIN}/app/projects/[id]/tasks`,
        $geoip_disable: true,
      },
    });
    expect(JSON.stringify(sent)).not.toMatch(/alice|0198c0de/i);
  });

  it("drops every event but a page view", () => {
    for (const event of ["$identify", "$autocapture", "$exception", "$set"])
      expect(cleanPageView(captured({ event }), settings, ORIGIN)).toBeNull();
  });
});

describe("the bands", () => {
  it("group Companies by size", () => {
    expect([0, 1, 10, 11, 50, 51, 200, 201].map(employeeBand)).toEqual([
      "0",
      "1-10",
      "1-10",
      "11-50",
      "11-50",
      "51-200",
      "51-200",
      "over 200",
    ]);
    expect([0, 1, 2, 5, 6, 20, 21].map(projectBand)).toEqual([
      "0",
      "1",
      "2-5",
      "2-5",
      "6-20",
      "6-20",
      "over 20",
    ]);
  });
});
