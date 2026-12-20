import { describe, expect, it } from "vitest";

import {
  NO_MENU_ACCESS,
  OWNER_MENU_ACCESS,
  type MenuAccess,
} from "@/lib/menu-access";

import { NO_ACCESS_PATH, homePathFor } from "./home-path";

function home(
  grants: MenuAccess["grants"],
  memberType: "normal" | "hrms" = "normal",
) {
  return homePathFor({ access: { owner: false, grants }, memberType });
}

describe("homePathFor (ADR CM-0059)", () => {
  it("lands whoever has Projects on the Projects home", () => {
    expect(homePathFor({ access: OWNER_MENU_ACCESS, memberType: null })).toBe(
      "/app/projects",
    );
    expect(
      home({
        "projects.project": ["read"],
        "reporting.project_dashboard": ["read"],
      }),
    ).toBe("/app/projects");
  });

  it("lands an HRMS Team Member on HRMS, or the first part of it they open", () => {
    expect(
      home({ "masters.labours": ["read"], "hrms.hrms": ["read"] }, "hrms"),
    ).toBe("/app/hrms");
    expect(home({ "hrms.leaves": ["read"] }, "hrms")).toBe("/app/hrms/leave");
  });

  it("lands a Role without Projects on the first screen in its menu", () => {
    expect(home({ "marketing.dashboard": ["read"] })).toBe("/app/marketing");
    expect(home({ "marketing.visits": ["read"] })).toBe(
      "/app/marketing/visits",
    );
    expect(home({ "reporting.project_dashboard": ["read"] })).toBe(
      "/app/dashboard",
    );
    expect(home({ "masters.suppliers": ["read"] })).toBe(
      "/app/masters/suppliers",
    );
    expect(home({ "organization.departments": ["read"] })).toBe(
      "/app/departments/manage",
    );
  });

  it("lands a Role that opens nothing on the page that says so", () => {
    for (const memberType of ["normal", "hrms", null] as const)
      expect(homePathFor({ access: NO_MENU_ACCESS, memberType })).toBe(
        NO_ACCESS_PATH,
      );
  });
});
