import { describe, expect, it } from "vitest";

import {
  MENUS,
  PermissionSet,
  hrmsDefaultPermissions,
  isMenuKey,
} from "@/src/shared-kernel/access";

import { seedRoleGrants, seedRoles } from "./role-seeds";

describe("role seed set (ADR CM-0030 §5)", () => {
  const seeded = seedRoles({
    workspaceId: "company-1",
    by: "user-1",
    now: new Date("2026-10-24T00:00:00Z"),
  });

  it("holds the eleven default Roles", () => {
    expect(seeded.map((role) => role.name)).toEqual([
      "Admin",
      "Project Manager",
      "Site Engineer",
      // ADR CM-0054: Labour and Vendor in; Site Supervisor out.
      "Labour",
      "Vendor",
      "Store Keeper",
      "Accountant",
      "Quality Control",
      "Structural Engineer",
      "HRMS Staff",
      // ADR CM-0040 §3.
      "Marketing",
    ]);
    expect(seeded.every((role) => role.isSeed)).toBe(true);
  });

  it("names only catalogue menus and grants only cells they support", () => {
    for (const { name, grants } of seedRoleGrants()) {
      for (const menu of Object.keys(grants))
        expect(isMenuKey(menu), `${name}: ${menu}`).toBe(true);
      const sanitized = PermissionSet.fromGrants(grants).toGrants();
      expect(sanitized, name).toEqual(grants);
    }
  });

  it("gives the Feed to exactly the Roles with Project View (ADR CM-0080 §2)", () => {
    for (const { name, permissions } of seeded)
      expect(permissions.has("reporting.feed", "read"), name).toBe(
        permissions.has("projects.project", "read"),
      );
  });

  it("gives Admin every supported cell, Role Management included", () => {
    const admin = seeded.find((role) => role.name === "Admin");
    for (const menu of MENUS)
      expect(admin?.permissions.mask(menu.key), menu.key).toBe(menu.supported);
    expect(admin?.permissions.has("organization.roles", "update")).toBe(true);
  });

  it("puts Vendor under Human Resources (ADR CM-0054), Labour and Site Engineer under Project and Execution (ADR CM-0065, CM-0067)", () => {
    const withDepartments = seedRoles({
      workspaceId: "company-1",
      by: "user-1",
      now: new Date("2026-10-24T00:00:00Z"),
      departments: [
        { id: "hr", name: "Human Resources" },
        { id: "mk", name: "Marketing" },
        { id: "pe", name: "Project and Execution" },
      ],
    });
    const departmentOf = Object.fromEntries(
      withDepartments.map((role) => [role.name, role.departmentId]),
    );
    expect(departmentOf).toEqual({
      Admin: null,
      "Project Manager": null,
      "Site Engineer": "pe",
      Labour: "pe",
      Vendor: "hr",
      "Store Keeper": null,
      Accountant: null,
      "Quality Control": null,
      "Structural Engineer": null,
      "HRMS Staff": null,
      Marketing: null,
    });
    // Labours and Vendors do not sign in: their Roles give no access.
    for (const name of ["Labour", "Vendor"])
      expect(
        withDepartments
          .find((role) => role.name === name)
          ?.permissions.toGrants(),
        name,
      ).toEqual({});
    // Without the Company's Departments, every seed is under none.
    expect(seeded.every((role) => role.departmentId == null)).toBe(true);
  });

  it("adds the Owner Role under Management, with no cells (ADR CM-0062 §3)", () => {
    const withManagement = seedRoles({
      workspaceId: "company-1",
      by: "user-1",
      now: new Date("2026-10-24T00:00:00Z"),
      departments: [
        { id: "hr", name: "Human Resources" },
        { id: "mg", name: "Management" },
      ],
    });
    const owners = withManagement.filter((role) => role.isOwner);
    expect(owners).toHaveLength(1);
    expect(owners[0]).toMatchObject({
      name: "Owner",
      departmentId: "mg",
      isSeed: true,
    });
    expect(owners[0]?.permissions.toGrants()).toEqual({});
    // Without Management there is nowhere to put it.
    expect(seeded.some((role) => role.isOwner)).toBe(false);
  });

  it("gives HRMS Staff the HRMS default set", () => {
    const hrms = seeded.find((role) => role.name === "HRMS Staff");
    expect(hrms?.permissions.equals(hrmsDefaultPermissions())).toBe(true);
  });
});
