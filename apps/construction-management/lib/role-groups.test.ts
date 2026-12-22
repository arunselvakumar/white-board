import { describe, expect, it } from "vitest";

import { groupRoles } from "./role-groups";

const HR = { id: "d-hr", name: "Human Resources" };
const MARKETING = { id: "d-mk", name: "Marketing" };
const EXECUTION = { id: "d-pe", name: "Project and Execution" };

const role = (
  name: string,
  department: typeof HR | null,
  description: string | null = null,
) => ({ name, department, description });

const ROLES = [
  role("Site Engineer", EXECUTION, "Daily worksheets"),
  role("Accountant", null, "Payments and bills"),
  role("labour", EXECUTION),
  role("Vendor", HR),
  role("Admin", null),
];

const shown = (groups: ReturnType<typeof groupRoles>) =>
  groups.map((group) => [
    group.department?.name ?? null,
    group.roles.map((item) => item.name),
  ]);

describe("groupRoles", () => {
  it("lists every Department by name, empty ones too, then the Roles under none", () => {
    expect(shown(groupRoles(ROLES, [EXECUTION, MARKETING, HR]))).toEqual([
      ["Human Resources", ["Vendor"]],
      ["Marketing", []],
      ["Project and Execution", ["labour", "Site Engineer"]],
      [null, ["Accountant", "Admin"]],
    ]);
  });

  it("leaves out No department when every Role is under one", () => {
    expect(shown(groupRoles([role("Vendor", HR)], [HR]))).toEqual([
      ["Human Resources", ["Vendor"]],
    ]);
  });

  it("still shows every Role, when the Departments did not load", () => {
    expect(shown(groupRoles(ROLES, []))).toEqual([
      ["Human Resources", ["Vendor"]],
      ["Project and Execution", ["labour", "Site Engineer"]],
      [null, ["Accountant", "Admin"]],
    ]);
  });

  it("searches names and descriptions, and drops groups with nothing left", () => {
    const departments = [HR, MARKETING, EXECUTION];
    expect(shown(groupRoles(ROLES, departments, " ENGINEER "))).toEqual([
      ["Project and Execution", ["Site Engineer"]],
    ]);
    expect(shown(groupRoles(ROLES, departments, "bills"))).toEqual([
      [null, ["Accountant"]],
    ]);
    expect(groupRoles(ROLES, departments, "crane")).toEqual([]);
  });

  it("keeps a whole Department its name matches, with no Roles too", () => {
    const departments = [HR, MARKETING, EXECUTION];
    expect(shown(groupRoles(ROLES, departments, "execution"))).toEqual([
      ["Project and Execution", ["labour", "Site Engineer"]],
    ]);
    expect(shown(groupRoles(ROLES, departments, "marketing"))).toEqual([
      ["Marketing", []],
    ]);
  });
});
