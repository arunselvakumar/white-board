import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { ROUTE_EVENTS } from "./route-events";

const APP = path.resolve(import.meta.dirname, "../../app");

function exportsPost(route: string): boolean {
  const file = path.join(APP, route, "route.ts");
  return (
    existsSync(file) &&
    /export (?:async function|const) POST\b/.test(readFileSync(file, "utf8"))
  );
}

const apiRoutes = readdirSync(path.join(APP, "api"), {
  recursive: true,
  encoding: "utf8",
})
  .filter((file) => file.endsWith(`${path.sep}route.ts`))
  .map((file) => `/api/${path.dirname(file).split(path.sep).join("/")}`);

/** Routes named like a decision on a document that are not one. */
const NOT_APPROVALS: readonly string[] = [
  // Has its own event, `salary_approved`.
  "/api/construction/hrms/salaries/approve",
  // The invited person turns the Company down.
  "/api/construction/organization/join-requests/[id]/reject",
];

describe("ROUTE_EVENTS", () => {
  it("names routes that exist and take POST", () => {
    const missing = Object.keys(ROUTE_EVENTS).filter(
      (route) => !exportsPost(route),
    );
    expect(missing).toEqual([]);
  });

  it("has every approval in the app", () => {
    const approvals = apiRoutes.filter(
      (route) =>
        /\/(?:bulk-)?(?:approve|reject)(?:-[a-z-]+)?$/.test(route) &&
        !NOT_APPROVALS.includes(route),
    );
    expect(approvals.length).toBeGreaterThan(40);
    const uncounted = approvals.filter(
      (route) => ROUTE_EVENTS[route]?.name !== "approval_decided",
    );
    expect(uncounted).toEqual([]);
  });
});
