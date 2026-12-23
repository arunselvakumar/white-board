import { describe, expect, it } from "vitest";

import { employeeLine, otherRolesLine } from "./role-employee-line";

const site = { id: "r-site", name: "Site Engineer", department: null };
const safety = { id: "r-safety", name: "Safety Engineer", department: null };
const planning = { id: "r-plan", name: "Planning Engineer", department: null };

const person = {
  employeeCode: "E-014",
  projects: [
    { id: "p1", name: "Lakeview Towers" },
    { id: "p2", name: "Metro Depot" },
  ],
  role: site,
  additionalRoles: [],
};

describe("an Employee in a Role's list (ADR CM-0073)", () => {
  it("shows the Employee Id and Projects", () => {
    expect(employeeLine(person)).toBe("E-014 · Lakeview Towers, Metro Depot");
    expect(employeeLine({ ...person, projects: [] })).toBe(
      "E-014 · No Project",
    );
    expect(employeeLine({ ...person, employeeCode: null })).toBe(
      "Lakeview Towers, Metro Depot",
    );
  });

  it("says nothing of other Roles when they hold only this one", () => {
    expect(otherRolesLine(person, "r-site")).toBeNull();
  });

  it("names what else they do under their main Role", () => {
    expect(
      otherRolesLine(
        { ...person, additionalRoles: [safety, planning] },
        "r-site",
      ),
    ).toBe("Also Safety Engineer, Planning Engineer");
  });

  it("names the main Role under one they hold besides it", () => {
    expect(
      otherRolesLine({ ...person, additionalRoles: [safety] }, "r-safety"),
    ).toBe("Main role: Site Engineer");
  });
});
