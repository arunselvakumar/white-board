import { describe, expect, it } from "vitest";

import { OWNER_MENU_ACCESS, type MenuAccess } from "@/lib/menu-access";
import { seedRoleGrants } from "@/src/organization/infrastructure/role-seeds";

import { filterMainMenu, mainMenuAreas } from "./main-menu-areas";

function menu(access: MenuAccess) {
  return mainMenuAreas(access).map((area) => area.item.label);
}

function rows(access: MenuAccess, label: string) {
  return mainMenuAreas(access)
    .find((area) => area.item.label === label)
    ?.groups?.flatMap((group) => group.sections.map((item) => item.label));
}

function seed(name: string): MenuAccess {
  const found = seedRoleGrants().find((role) => role.name === name);
  if (found == null) throw new Error(`No seed Role ${name}`);
  return { owner: false, grants: found.grants };
}

describe("mainMenuAreas (ADR CM-0059)", () => {
  it("shows the Owner every area", () => {
    expect(menu(OWNER_MENU_ACCESS)).toEqual([
      "Feed",
      "Dashboard",
      "Projects",
      "Departments",
      "Workspace",
      "Masters",
      "Settings",
    ]);
  });

  it("shows nothing to a Role with no grant", () => {
    expect(menu({ owner: false, grants: {} })).toEqual([]);
    expect(menu(seed("Labour"))).toEqual([]);
    expect(menu(seed("Vendor"))).toEqual([]);
  });

  it("leaves Projects out without Project View", () => {
    const access: MenuAccess = {
      owner: false,
      grants: { "projects.project": ["create"], "masters.tags": ["read"] },
    };
    expect(menu(access)).toEqual(["Masters"]);
  });

  it("shows the Feed only with Project View as well (ADR CM-0080 §2)", () => {
    const access = (menus: string[]): MenuAccess => ({
      owner: false,
      grants: Object.fromEntries(menus.map((key) => [key, ["read"]])),
    });
    expect(menu(access(["reporting.feed"]))).toEqual([]);
    expect(menu(access(["projects.project"]))).toEqual(["Projects"]);
    expect(menu(access(["reporting.feed", "projects.project"]))).toEqual([
      "Feed",
      "Projects",
    ]);
  });

  it("gives each default Role its own areas", () => {
    expect(menu(seed("Marketing"))).toEqual(["Departments"]);
    expect(rows(seed("Marketing"), "Departments")).toEqual(["Marketing"]);
    expect(menu(seed("HRMS Staff"))).toEqual(["Departments"]);
    expect(rows(seed("HRMS Staff"), "Departments")).toEqual([
      "Human Resources",
    ]);
    expect(menu(seed("Accountant"))).toEqual([
      "Feed",
      "Projects",
      "Departments",
      "Workspace",
      "Masters",
    ]);
    expect(rows(seed("Accountant"), "Workspace")).toEqual([
      "Central Payment",
      "Party Balance",
      "Central Reports",
    ]);
    expect(rows(seed("Store Keeper"), "Workspace")).toEqual([
      "Central Store",
      "Central Inventory",
    ]);
    expect(rows(seed("Quality Control"), "Masters")).toEqual([
      "Contractors",
      "Issue Categories",
    ]);
  });

  it("never finds by search what the Role does not open", () => {
    const search = (access: MenuAccess, query: string) =>
      filterMainMenu(mainMenuAreas(access), query).length;
    expect(search(OWNER_MENU_ACCESS, "supplier")).toBe(1);
    expect(search(seed("Quality Control"), "supplier")).toBe(0);
    expect(search(seed("Marketing"), "projects")).toBe(0);
    expect(search(seed("Marketing"), "employees")).toBe(0);
  });
});
