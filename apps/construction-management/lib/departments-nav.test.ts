import { describe, expect, it } from "vitest";

import {
  HUMAN_RESOURCES,
  MARKETING_DEPARTMENT,
  activeDepartment,
  departmentCardAt,
  departmentMenuAt,
  humanResourcesGroups,
  marketingGroups,
  visibleDepartments,
} from "./departments-nav";
import { HRMS_SECTIONS } from "./hrms-nav";
import {
  NO_MENU_ACCESS,
  OWNER_MENU_ACCESS,
  type MenuAccess,
} from "./menu-access";

function role(grants: MenuAccess["grants"]): MenuAccess {
  return { owner: false, grants };
}

describe("Departments (ADR CM-0046)", () => {
  it("puts Staff, then attendance, leave and salary with one card per area, on Human Resources", () => {
    const groups = humanResourcesGroups(OWNER_MENU_ACCESS);
    expect(groups.map((group) => group.label)).toEqual([
      "Staff",
      "Attendance, leave and salary",
    ]);
    expect(groups[0]?.sections.map((card) => card.label)).toEqual([
      "Employees",
      "Vendor",
      "Grades",
      "Role Management",
    ]);
    expect(groups[1]?.sections.map((card) => card.href)).toEqual(
      HRMS_SECTIONS.map((section) => section.href),
    );
    for (const card of groups.flatMap((group) => group.sections))
      expect(card.description).not.toBe("");
  });

  it("shows only the Human Resources cards the Role opens, and no empty group", () => {
    const groups = humanResourcesGroups(
      role({ "hrms.leaves": ["read"], "hrms.holidays": ["read"] }),
    );
    expect(groups.map((group) => group.label)).toEqual([
      "Attendance, leave and salary",
    ]);
    // Holidays is a page of Configuration.
    expect(groups[0]?.sections.map((card) => card.label)).toEqual([
      "Leave",
      "Configuration",
    ]);
    expect(humanResourcesGroups(NO_MENU_ACCESS)).toEqual([]);
  });

  it("shows Marketing's cards the Role opens, and no group without one", () => {
    expect(
      marketingGroups(
        role({ "marketing.visits": ["read"], "marketing.companies": ["read"] }),
      )[0]?.sections.map((card) => card.label),
    ).toEqual(["Visits", "Companies"]);
    expect(marketingGroups(NO_MENU_ACCESS)).toEqual([]);
  });

  it("lists a department only with one of its screens", () => {
    const names = (access: MenuAccess) =>
      visibleDepartments(access).map(({ department }) => department.label);
    expect(names(OWNER_MENU_ACCESS)).toEqual(["Human Resources", "Marketing"]);
    expect(names(role({ "marketing.visits": ["read"] }))).toEqual([
      "Marketing",
    ]);
    expect(names(role({ "masters.vendors": ["read"] }))).toEqual([
      "Human Resources",
    ]);
    expect(names(role({ "projects.project": ["read"] }))).toEqual([]);
    // A Project's Attendance is not Human Resources (ADR CM-0071).
    expect(names(role({ "labour.attendance": ["read", "create"] }))).toEqual(
      [],
    );
  });

  it("finds the department of its page and of every screen in it", () => {
    for (const path of [
      HUMAN_RESOURCES.href,
      "/app/staff",
      "/app/staff/employees",
      "/app/staff/roles/r1",
      "/app/hrms",
      "/app/hrms/attendance/team",
    ])
      expect(activeDepartment(path)).toBe(HUMAN_RESOURCES);
    for (const path of [
      MARKETING_DEPARTMENT.href,
      "/app/marketing",
      "/app/marketing/visits/v1",
    ])
      expect(activeDepartment(path)).toBe(MARKETING_DEPARTMENT);
    for (const path of [
      "/app/departments",
      "/app/staffing",
      "/app/marketingx",
      "/app/masters/departments",
      "/app/projects",
    ])
      expect(activeDepartment(path)).toBeUndefined();
  });
});

describe("a department's own sidebar menu (ADR CM-0047)", () => {
  const ALL = OWNER_MENU_ACCESS;

  it("shows on the department's page and every one of its screens", () => {
    for (const path of [
      HUMAN_RESOURCES.href,
      "/app/staff/employees",
      "/app/hrms/leave/my",
    ])
      expect(departmentMenuAt(path, ALL)?.department).toBe(HUMAN_RESOURCES);
    for (const path of [MARKETING_DEPARTMENT.href, "/app/marketing/team"])
      expect(departmentMenuAt(path, ALL)?.department).toBe(
        MARKETING_DEPARTMENT,
      );
    for (const path of ["/app/departments", "/app/projects", "/app/masters"])
      expect(departmentMenuAt(path, ALL)).toBeUndefined();
  });

  it("keeps the main menu on the screens of a department the Role does not open", () => {
    const access = role({ "masters.labours": ["read"] });
    expect(departmentMenuAt("/app/marketing/visits", access)).toBeUndefined();
    expect(departmentMenuAt("/app/staff/employees", access)?.department).toBe(
      HUMAN_RESOURCES,
    );
  });

  it("lights the screen with the longest address the path is on", () => {
    const groups = humanResourcesGroups(OWNER_MENU_ACCESS);
    const at = (path: string) => departmentCardAt(groups, path)?.label;
    expect(at("/app/hrms")).toBe("Dashboard");
    expect(at("/app/hrms/attendance/team")).toBe("Attendance");
    expect(at("/app/staff/roles/r1")).toBe("Role Management");
    expect(at("/app/staff/employees-old")).toBeUndefined();
    expect(at(HUMAN_RESOURCES.href)).toBeUndefined();
    expect(
      departmentCardAt(marketingGroups(OWNER_MENU_ACCESS), "/app/marketing")
        ?.label,
    ).toBe("Dashboard");
    expect(
      departmentCardAt(
        marketingGroups(OWNER_MENU_ACCESS),
        "/app/marketing/follow-ups/f1",
      )?.label,
    ).toBe("Follow-ups");
  });
});
