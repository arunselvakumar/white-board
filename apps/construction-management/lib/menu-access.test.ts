import { describe, expect, it } from "vitest";

import { fromMask, menuByKey } from "@/src/shared-kernel/access";

import { MANAGE_DEPARTMENTS } from "./departments-nav";
import { HRMS_PAGES, hrmsSectionHome, hrmsSections } from "./hrms-nav";
import { MARKETING_SECTIONS } from "./marketing-nav";
import { MASTERS_GROUPS, MASTERS_SECTIONS } from "./masters-nav";
import {
  NO_MENU_ACCESS,
  OWNER_MENU_ACCESS,
  opened,
  openedGroups,
  opens,
  read,
  type MenuAccess,
  type MenuNeed,
} from "./menu-access";
import { SETTINGS_SECTIONS } from "./settings-nav";
import { STAFF_SECTIONS } from "./staff-nav";
import { WORKSPACE_GROUPS } from "./workspace-nav";

function role(grants: MenuAccess["grants"]): MenuAccess {
  return { owner: false, grants };
}

describe("opens (ADR CM-0059)", () => {
  it("opens everything for the Owner and nothing without a grant", () => {
    for (const need of ["owner", read("projects.project")] as const) {
      expect(opens(OWNER_MENU_ACCESS, need)).toBe(true);
      expect(opens(NO_MENU_ACCESS, need)).toBe(false);
    }
  });

  it("needs the flag itself, not just the menu", () => {
    const access = role({ "projects.project": ["create"] });
    expect(opens(access, read("projects.project"))).toBe(false);
    expect(opens(access, ["projects.project", "create"])).toBe(true);
  });

  it("takes any or all of several", () => {
    const access = role({ "hrms.leaves": ["approve"] });
    const approve: MenuNeed = ["hrms.leaves", "approve"];
    const reject: MenuNeed = ["hrms.leaves", "reject"];
    expect(opens(access, { any: [approve, reject] })).toBe(true);
    expect(opens(access, { all: [approve, reject] })).toBe(false);
  });
});

describe("what each entry needs", () => {
  function cells(need: MenuNeed): (readonly [string, string])[] {
    if (need === "owner") return [];
    if ("any" in need) return need.any.flatMap(cells);
    if ("all" in need) return need.all.flatMap(cells);
    return [need];
  }

  it("is always a cell the Permission Matrix can grant", () => {
    const entries = [
      ...STAFF_SECTIONS,
      ...HRMS_PAGES,
      ...MARKETING_SECTIONS,
      ...MASTERS_SECTIONS,
      ...SETTINGS_SECTIONS,
      ...WORKSPACE_GROUPS.flatMap((group) => group.sections),
      MANAGE_DEPARTMENTS,
    ];
    for (const entry of entries)
      for (const [menu, flag] of cells(entry.needs)) {
        const { supported } = supportedBy(menu);
        expect(supported, `${entry.href}: ${menu} ${flag}`).toContain(flag);
      }
  });

  it("opens each master by its own menu only", () => {
    const groups = openedGroups(
      role({ "masters.suppliers": ["read"], "masters.tags": ["read"] }),
      MASTERS_GROUPS,
    );
    expect(
      groups.map((group) => [
        group.label,
        group.sections.map((section) => section.label),
      ]),
    ).toEqual([
      ["Parties", ["Suppliers"]],
      ["Tasks & Issues", ["Tags"]],
    ]);
  });

  it("keeps the Owner's settings from everyone else", () => {
    const labels = opened(
      role({ "organization.settings": ["read"] }),
      SETTINGS_SECTIONS,
    ).map((section) => section.title);
    expect(labels).toContain("Sequence IDs");
    expect(labels).not.toContain("Company");
    expect(labels).not.toContain("Backup & export");
  });
});

describe("HRMS tabs", () => {
  const STAFF = role({
    "hrms.hrms": ["read"],
    "hrms.holidays": ["read"],
    "hrms.attendance": ["create", "read", "notification"],
    "hrms.leaves": ["create", "read", "notification"],
    "hrms.salaries": ["read"],
  });

  it("gives HRMS Staff their own pages, not the team's", () => {
    expect(
      hrmsSections(STAFF).map((section) => [
        section.label,
        section.pages.map((page) => page.label),
      ]),
    ).toEqual([
      ["Dashboard", ["Dashboard"]],
      ["Attendance", ["My Attendance"]],
      ["Leave", ["My Leaves"]],
      ["Salary", ["My Salary"]],
      ["Configuration", ["Holidays"]],
    ]);
  });

  it("shows All Employees only with both Attendance menus (ADR CM-0071)", () => {
    const attendance = (grants: MenuAccess["grants"]) =>
      hrmsSections(role(grants)).flatMap((section) =>
        section.pages.map((page) => page.label),
      );
    expect(attendance({ "labour.attendance": ["read"] })).toEqual([]);
    expect(attendance({ "hrms.attendance": ["read"] })).toEqual([
      "My Attendance",
    ]);
    expect(
      attendance({
        "labour.attendance": ["read"],
        "hrms.attendance": ["read"],
      }),
    ).toEqual(["My Attendance", "All Employees"]);
  });

  it("opens a section on the first page the Role opens", () => {
    expect(hrmsSectionHome(STAFF, "configuration")).toBe(
      "/app/hrms/configuration/holidays",
    );
    // None: the first page, which says there is no access.
    expect(hrmsSectionHome(NO_MENU_ACCESS, "configuration")).toBe(
      "/app/hrms/configuration/settings",
    );
  });
});

function supportedBy(key: string): { supported: string[] } {
  const menu = menuByKey(key);
  if (menu == null) return { supported: [] };
  return { supported: fromMask(menu.supported) };
}
