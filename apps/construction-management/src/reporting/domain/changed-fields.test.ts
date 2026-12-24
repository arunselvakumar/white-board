import { describe, expect, it } from "vitest";

import {
  CHANGED_FIELDS,
  changedFields,
  roleIdsIn,
  SHOWN_VALUES,
  type ChangedValues,
} from "./changed-fields";

const roles = new Map([
  ["r1", "Site Engineer"],
  ["r2", "Planning Engineer"],
]);
const read = (changed: ChangedValues) =>
  changedFields(changed, (id) => roles.get(id) ?? null).map(
    ({ label, from, to, shown }) =>
      shown ? [label, from, to] : [label, "changed"],
  );

describe("changedFields (ADR CM-0082 §2)", () => {
  it("shows a name, a Role and a date before and after", () => {
    expect(
      read({
        dueDate: ["2026-12-01", "2026-12-24"],
        roleId: ["r1", "r2"],
        name: ["Chithra D", "Chithra Devi"],
      }),
    ).toEqual([
      ["Name", "Chithra D", "Chithra Devi"],
      ["Role", "Site Engineer", "Planning Engineer"],
      ["Due date", "1 Dec 2026", "24 Dec 2026"],
    ]);
  });

  it("says only that a mobile changed", () => {
    expect(read({ mobile: true })).toEqual([["Mobile", "changed"]]);
    expect(SHOWN_VALUES).not.toContain("mobile");
    expect(SHOWN_VALUES).not.toContain("email");
  });

  it("leaves out what it does not list, and never lists money or ID numbers", () => {
    expect(read({ baseSalary: [1, 2], aadhaar: ["1", "2"] })).toEqual([]);
    for (const key of CHANGED_FIELDS)
      expect(key).not.toMatch(
        /amount|salary|wage|rate|price|bank|ifsc|aadhaar|pan|account|value/i,
      );
  });

  it("does not show a value it cannot read", () => {
    expect(read({ roleId: ["gone", "also-gone"] })).toEqual([
      ["Role", "changed"],
    ]);
    expect(read({ name: [null, ""] })).toEqual([]);
  });

  it("finds the Roles to look up", () => {
    expect(roleIdsIn({ roleId: ["r1", null] })).toEqual(["r1"]);
    expect(roleIdsIn({ roleId: true })).toEqual([]);
    expect(roleIdsIn(null)).toEqual([]);
  });
});
