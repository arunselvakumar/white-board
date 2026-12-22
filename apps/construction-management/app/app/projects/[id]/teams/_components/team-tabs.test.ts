import { describe, expect, it } from "vitest";

import { pickRoleTab, roleTabs } from "./team-tabs";

const LABOUR = "0190c0de-0000-7000-8000-000000000001";
const SAFETY = "0190c0de-0000-7000-8000-000000000002";
const mason = { id: "c-mason", name: "Mason", total: 2 };

const team = {
  total: 4,
  labourCategories: [mason],
  roles: [
    { id: LABOUR, name: "Labour", total: 3, labourCategories: [mason] },
    { id: SAFETY, name: "Safety Engineer", total: 0, labourCategories: [] },
  ],
  other: { total: 1, labourCategories: [] },
};

describe("the Role tabs of a Project's Teams (ADR CM-0067)", () => {
  it("has All, every Role of the Department in its order, empty ones too, then Other", () => {
    expect(
      roleTabs(team).map((tab) => [tab.key, tab.label, tab.total]),
    ).toEqual([
      ["all", "All", 4],
      [LABOUR, "Labour", 3],
      [SAFETY, "Safety Engineer", 0],
      ["other", "Other", 1],
    ]);
  });

  it("leaves Other out while everyone is on a Role of the Department", () => {
    expect(
      roleTabs({ ...team, other: { total: 0, labourCategories: [] } }).map(
        (tab) => tab.label,
      ),
    ).toEqual(["All", "Labour", "Safety Engineer"]);
  });

  it("has only All when the Department has no Roles and nobody is here", () => {
    expect(
      roleTabs({
        total: 0,
        labourCategories: [],
        roles: [],
        other: { total: 0, labourCategories: [] },
      }).map((tab) => tab.label),
    ).toEqual(["All"]);
  });

  it("opens the tab in the address, or All when it is missing or gone", () => {
    const tabs = roleTabs(team);
    expect(pickRoleTab(tabs, SAFETY).label).toBe("Safety Engineer");
    expect(pickRoleTab(tabs, "other").label).toBe("Other");
    expect(pickRoleTab(tabs, null).label).toBe("All");
    expect(pickRoleTab(tabs, "0190c0de-gone").label).toBe("All");
  });
});
