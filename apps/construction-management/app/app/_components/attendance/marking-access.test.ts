import { describe, expect, it } from "vitest";

import { markingAccess } from "./marking-access";

const NOTHING = { create: false, update: false, delete: false };
const EVERYTHING = { create: true, update: true, delete: true };

describe("markingAccess", () => {
  it("should need Create to mark a new day", () => {
    const row = { canMark: true, attendance: null };
    expect(markingAccess(row, { ...NOTHING, create: true })).toEqual({
      canMark: true,
      canClear: false,
      heldByRole: false,
    });
    expect(markingAccess(row, { ...EVERYTHING, create: false })).toEqual({
      canMark: false,
      canClear: false,
      heldByRole: true,
    });
  });

  it("should need Update to change a saved day, and Delete to clear it", () => {
    const row = { canMark: true, attendance: {} };
    expect(markingAccess(row, { ...NOTHING, update: true })).toEqual({
      canMark: true,
      canClear: false,
      heldByRole: false,
    });
    expect(markingAccess(row, { ...EVERYTHING, update: false })).toEqual({
      canMark: false,
      canClear: true,
      heldByRole: true,
    });
  });

  it("should stay closed for someone off the Project, whatever the Role", () => {
    const row = { canMark: false, attendance: {} };
    expect(markingAccess(row, EVERYTHING)).toEqual({
      canMark: false,
      canClear: false,
      heldByRole: false,
    });
  });
});
