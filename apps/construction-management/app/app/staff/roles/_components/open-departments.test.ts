import { afterEach, describe, expect, it } from "vitest";

import {
  forgetSavedRole,
  showSavedRole,
  takeScrollTo,
} from "./open-departments";

const marketing = { id: "marketing" };
const accounts = { id: "accounts" };

describe("takeScrollTo", () => {
  afterEach(forgetSavedRole);

  it("should answer once, when the saved Role is on the list", () => {
    const role = { id: "role", department: marketing };
    showSavedRole(role, true);
    expect(takeScrollTo({ id: "other", department: marketing })).toBe(false);
    expect(takeScrollTo(role)).toBe(true);
    expect(takeScrollTo(role)).toBe(false);
  });

  it("should wait for the new Department, when the list still has the Role under the old one", () => {
    showSavedRole({ id: "role", department: accounts }, false);
    expect(takeScrollTo({ id: "role", department: marketing })).toBe(false);
    expect(takeScrollTo({ id: "role", department: accounts })).toBe(true);
  });

  it("should wait for no Department, when the Role was moved out of one", () => {
    showSavedRole({ id: "role", department: null }, false);
    expect(takeScrollTo({ id: "role", department: marketing })).toBe(false);
    expect(takeScrollTo({ id: "role", department: null })).toBe(true);
  });

  it("should not scroll, when the list was left first", () => {
    const role = { id: "role", department: marketing };
    showSavedRole(role, false);
    forgetSavedRole();
    expect(takeScrollTo(role)).toBe(false);
  });
});
