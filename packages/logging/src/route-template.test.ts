import { describe, expect, it } from "vitest";

import { routeTemplate } from "./route-template";

describe("routeTemplate", () => {
  it.each([
    [
      "/app/projects/0193b7a2-6c1e-7f00-8a11-2b3c4d5e6f70/teams",
      "/app/projects/[id]/teams",
    ],
    ["/join/Zk3vQ8xT1mPq7LrW", "/join/[id]"],
    ["/accept-invitation?id=secret#x", "/accept-invitation"],
    ["/students/aB3dE6gH9jK2mN5pQ8sT1vW4yZ7bC0dF", "/students/[id]"],
    ["https://app.test/api/classes/12/2026-12-22", "/api/classes/[id]/[id]"],
    [
      "/api/training-institute/reports/attendance-summary",
      "/api/training-institute/reports/attendance-summary",
    ],
    ["/app/hrms/configuration/branches", "/app/hrms/configuration/branches"],
    ["/", "/"],
  ])("%s -> %s", (path, expected) => {
    expect(routeTemplate(path)).toBe(expected);
  });
});
