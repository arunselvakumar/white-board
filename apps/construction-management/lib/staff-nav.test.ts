import { describe, expect, it } from "vitest";

import { OWNER_MENU_ACCESS, type MenuAccess } from "./menu-access";
import {
  activeStaffSection,
  addRolePath,
  employeeCount,
  employeePagePath,
  employeesOnRolePath,
  roleCount,
  rolePath,
  staffSections,
} from "./staff-nav";

describe("staffSections", () => {
  it("has Employees, Vendor, Grades, then Role Management, all under /app/staff (ADR CM-0062)", () => {
    expect(
      staffSections(OWNER_MENU_ACCESS).map((section) => section.label),
    ).toEqual(["Employees", "Vendor", "Grades", "Role Management"]);
    expect(
      staffSections(OWNER_MENU_ACCESS).map((section) => section.href),
    ).toEqual([
      "/app/staff/employees",
      "/app/staff/vendors",
      "/app/staff/grades",
      "/app/staff/roles",
    ]);
  });

  it("lists only what the Role opens (ADR CM-0059)", () => {
    const labels = (grants: MenuAccess["grants"]) =>
      staffSections({ owner: false, grants }).map((section) => section.label);
    expect(labels({})).toEqual([]);
    expect(labels({ "masters.vendors": ["read"] })).toEqual(["Vendor"]);
    expect(labels({ "masters.labours": ["read"] })).toEqual([
      "Employees",
      "Grades",
    ]);
    expect(labels({ "organization.roles": ["read"] })).toEqual([
      "Role Management",
    ]);
    // The "Role Management" key of the matrix opens it too (ADR CM-0062 §1).
    expect(labels({ "organization.team_members": ["read"] })).toEqual([
      "Role Management",
    ]);
  });

  it("opens Employees with a Role filled in (ADR CM-0073)", () => {
    expect(employeesOnRolePath("r1")).toBe("/app/staff/employees?roleId=r1");
  });

  it("finds the section a page belongs to", () => {
    expect(activeStaffSection("/app/staff/employees")?.label).toBe("Employees");
    expect(activeStaffSection("/app/staff/employees/new")?.label).toBe(
      "Employees",
    );
    expect(activeStaffSection(employeePagePath("e1"))?.label).toBe("Employees");
    expect(activeStaffSection("/app/staff/vendors/v1")?.label).toBe("Vendor");
    expect(activeStaffSection("/app/staff/grades")?.label).toBe("Grades");
    // The old pages are gone, with no redirects (ADR CM-0055 §5).
    expect(activeStaffSection("/app/staff/labours")).toBeUndefined();
    expect(activeStaffSection("/app/staff/site-engineers")).toBeUndefined();
    // Office Staff are Employees now, with no redirect (ADR CM-0062 §1).
    expect(activeStaffSection("/app/staff/office-staff")).toBeUndefined();
    expect(activeStaffSection("/app/staff/office-staff/new")).toBeUndefined();
    expect(activeStaffSection(rolePath("r1"))?.label).toBe("Role Management");
    expect(activeStaffSection("/app/staff")).toBeUndefined();
    expect(activeStaffSection("/app/staff/employeesx")).toBeUndefined();
    // Labour Categories are under Masters (ADR CM-0035).
    expect(
      activeStaffSection("/app/masters/labour-categories"),
    ).toBeUndefined();
    expect(activeStaffSection("/app/masters")).toBeUndefined();
  });
});

describe("addRolePath", () => {
  it("carries the Department Add Role was clicked on (ADR CM-0069)", () => {
    expect(addRolePath("d1")).toBe("/app/staff/roles/new?department=d1");
    expect(addRolePath(null)).toBe("/app/staff/roles/new");
  });
});

describe("roleCount", () => {
  it("counts the Roles under a Department", () => {
    expect(roleCount(0)).toBe("0 Roles");
    expect(roleCount(1)).toBe("1 Role");
    expect(roleCount(5)).toBe("5 Roles");
  });
});

describe("employeeCount", () => {
  it("counts Employees, on a Role or in a list (ADR CM-0062 §1)", () => {
    expect(employeeCount(0)).toBe("0 Employees");
    expect(employeeCount(1)).toBe("1 Employee");
    expect(employeeCount(12)).toBe("12 Employees");
  });
});
