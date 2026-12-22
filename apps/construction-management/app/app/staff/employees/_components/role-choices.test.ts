import { describe, expect, it } from "vitest";

import {
  NO_DEPARTMENT,
  defaultRoleAssignment,
  departmentChoices,
  pickableRoles,
  repeatedRoles,
  rolePhrase,
  rolesUnder,
  type RoleOption,
} from "./role-choices";

const HR = { id: "d-hr", name: "Human Resources" };
const SITE = { id: "d-site", name: "Site" };
const PE = { id: "d-pe", name: "Project and Execution" };

const roles: RoleOption[] = [
  { id: "r-se", name: "Site Engineer", department: HR },
  { id: "r-labour", name: "Labour", department: PE },
  { id: "r-vendor", name: "Vendor", department: HR },
  { id: "r-mason", name: "Mason", department: SITE },
  { id: "r-driver", name: "Driver", department: null },
];

describe("Department and Role choices (ADR CM-0055 §2)", () => {
  it("lists live Departments by name, then No department when a Role has none", () => {
    expect(departmentChoices([SITE, PE, HR], roles)).toEqual([
      { value: "d-hr", label: "Human Resources" },
      { value: "d-pe", label: "Project and Execution" },
      { value: "d-site", label: "Site" },
      { value: NO_DEPARTMENT, label: "No department" },
    ]);
    expect(
      departmentChoices(
        [HR],
        roles.filter((role) => role.department != null),
      ).map((choice) => choice.value),
    ).toEqual(["d-hr"]);
  });

  it("offers only the Roles under the chosen Department, by name", () => {
    expect(rolesUnder(roles, "d-hr").map((role) => role.name)).toEqual([
      "Site Engineer",
      "Vendor",
    ]);
    expect(rolesUnder(roles, NO_DEPARTMENT).map((role) => role.id)).toEqual([
      "r-driver",
    ]);
    expect(rolesUnder(roles, "")).toEqual([]);
  });

  it("starts Add Employee on Project and Execution → Labour, or blank without it (ADR CM-0065)", () => {
    expect(defaultRoleAssignment(roles)).toEqual({
      departmentId: "d-pe",
      roleId: "r-labour",
    });
    expect(
      defaultRoleAssignment([
        { id: "r-labour", name: "Labour", department: SITE },
      ]),
    ).toEqual({ departmentId: "", roleId: "" });
    // Labour left under Human Resources (as before ADR CM-0065) is not the default.
    expect(
      defaultRoleAssignment([
        { id: "r-labour", name: "Labour", department: HR },
      ]),
    ).toEqual({ departmentId: "", roleId: "" });
  });

  it("never offers the Owner Role, nor Management when it holds only that (ADR CM-0062 §3)", () => {
    const MANAGEMENT = { id: "d-mgmt", name: "Management" };
    const withOwner: RoleOption[] = [
      ...roles,
      { id: "r-owner", name: "Owner", department: MANAGEMENT, isOwner: true },
    ];
    expect(pickableRoles(withOwner).map((role) => role.id)).not.toContain(
      "r-owner",
    );
    expect(
      departmentChoices([SITE, HR, MANAGEMENT], withOwner).map(
        (choice) => choice.label,
      ),
    ).toEqual(["Human Resources", "Site", "No department"]);
    // A Role the Company added under Management keeps it on offer.
    const director: RoleOption = {
      id: "r-director",
      name: "Director",
      department: MANAGEMENT,
    };
    expect(
      departmentChoices([MANAGEMENT], [...withOwner, director]).map(
        (choice) => choice.label,
      ),
    ).toContain("Management");
    expect(
      rolesUnder(pickableRoles([...withOwner, director]), "d-mgmt").map(
        (role) => role.name,
      ),
    ).toEqual(["Director"]);
  });
});

describe("rolePhrase", () => {
  it("names one Role, two or more (ADR CM-0070)", () => {
    expect(rolePhrase(["Labour"])).toBe("the Labour Role");
    expect(rolePhrase(["Safety Engineer", "Site Engineer"])).toBe(
      "the Safety Engineer and Site Engineer Roles",
    );
  });
});

describe("repeatedRoles", () => {
  it("finds a Role chosen again, on the later row (ADR CM-0070)", () => {
    const others = ["r-se", "r-mason", "r-mason", "", ""].map((roleId) => ({
      roleId,
    }));
    expect(repeatedRoles("r-se", others)).toEqual([0, 2]);
    expect(repeatedRoles("r-labour", [{ roleId: "r-se" }])).toEqual([]);
  });
});
