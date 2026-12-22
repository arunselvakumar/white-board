import { describe, expect, it } from "vitest";

import {
  MENUS,
  menuByKey,
  type Menu,
  type MenuKey,
  type PermissionGrants,
} from "@/src/shared-kernel/access";

import {
  byCategory,
  categoriesAround,
  columnState,
  effectiveGrants,
  filterMenus,
  flagsUsed,
  grantedCount,
  groupState,
  maskOf,
  matrixDepartments,
  setColumn,
  setGroup,
  savedOffDepartments,
  shownOffDepartments,
  supportedCount,
  toggleCell,
} from "./permission-matrix";

function menu(key: MenuKey): Menu {
  const found = menuByKey(key);
  if (found == null) throw new Error(key);
  return found;
}

const project = menu("projects.project"); // CRUDF
const locations = menu("projects.locations"); // CRUD
const gallery = menu("projects.gallery"); // R

describe("Permission Matrix helpers", () => {
  it("toggles one cell, keeps flag order and drops empty menus", () => {
    let grants: PermissionGrants = {};
    grants = toggleCell(grants, project, "update", true);
    grants = toggleCell(grants, project, "create", true);
    expect(grants).toEqual({ "projects.project": ["create", "update"] });
    grants = toggleCell(grants, project, "create", false);
    grants = toggleCell(grants, project, "update", false);
    expect(grants).toEqual({});
  });

  it("never grants a cell the menu does not support", () => {
    const grants = toggleCell({}, project, "approve", true);
    expect(grants).toEqual({});
    expect(maskOf({ "projects.project": ["approve", "read"] }, project)).toBe(
      maskOf({ "projects.project": ["read"] }, project),
    );
  });

  it("does not change the value it was given", () => {
    const grants: PermissionGrants = { "projects.locations": ["read"] };
    toggleCell(grants, locations, "create", true);
    setGroup(grants, [locations], false);
    expect(grants).toEqual({ "projects.locations": ["read"] });
  });

  it("selects a column only where the menu supports the flag", () => {
    const menus = [project, locations, gallery];
    const created = setColumn({}, menus, "create", true);
    expect(created).toEqual({
      "projects.project": ["create"],
      "projects.locations": ["create"],
    });
    expect(columnState(created, menus, "create")).toBe("all");
    expect(columnState(created, menus, "read")).toBe("none");
    expect(columnState(created, menus, "approve")).toBeNull();
    expect(columnState({ "projects.gallery": ["read"] }, menus, "read")).toBe(
      "some",
    );
    expect(setColumn(created, menus, "create", false)).toEqual({});
  });

  it("selects and clears a whole category and counts its cells", () => {
    const menus = [project, locations, gallery];
    expect(supportedCount(menus)).toBe(10);
    const all = setGroup({ "hrms.hrms": ["read"] }, menus, true);
    expect(grantedCount(all, menus)).toBe(10);
    expect(groupState(all, menus)).toBe("all");
    expect(all["hrms.hrms"]).toEqual(["read"]);
    const some = toggleCell(all, gallery, "read", false);
    expect(groupState(some, menus)).toBe("some");
    expect(setGroup(all, menus, false)).toEqual({ "hrms.hrms": ["read"] });
    expect(groupState({}, menus)).toBe("none");
  });

  it("filters menus by label, ignoring case", () => {
    expect(filterMenus(MENUS, "  purchase  ").map((m) => m.label)).toEqual(
      expect.arrayContaining(["Purchase Request"]),
    );
    expect(filterMenus(MENUS, "")).toBe(MENUS);
    expect(filterMenus(MENUS, "zzz")).toEqual([]);
  });

  it("groups menus in category order and leaves empty categories out", () => {
    const groups = byCategory(MENUS);
    expect(groups[0]?.label).toBe("Project Management");
    expect(groups.reduce((sum, group) => sum + group.menus.length, 0)).toBe(
      MENUS.length,
    );
    expect(byCategory([gallery]).map((group) => group.key)).toEqual([
      "project_management",
    ]);
  });
});

describe("Departments in the matrix (ADR CM-0072)", () => {
  it("shows every menu exactly once: around, inside a department, or as Manage Departments", () => {
    const { before, after } = categoriesAround(MENUS);
    expect(before.map((item) => item.key)).toEqual(["project_management"]);
    expect(after.map((item) => item.label)).toEqual([
      "Payment & Accounting",
      "Materials",
      "Master records",
      "Central store",
      "Others",
    ]);
    const departments = matrixDepartments();
    expect(
      departments.map((item) => [
        item.label,
        item.groups.map((group) => group.label),
      ]),
    ).toEqual([
      ["Human Resources", ["Staff", "Attendance, leave and salary"]],
      ["Marketing", ["Marketing"]],
    ]);
    const shown = [
      ...before,
      ...departments.flatMap((item) => item.groups),
      ...after,
    ].flatMap((group) => group.menus.map((item) => item.key));
    expect([...shown, "organization.departments"].sort()).toEqual(
      MENUS.map((item) => item.key).sort(),
    );
  });

  it("finds a department by its own or a group's name, or by a menu in it", () => {
    const find = (query: string) =>
      matrixDepartments(query).map((item) => [
        item.key,
        item.groups.flatMap((group) => group.menus).length,
      ]);
    expect(find("human resources")).toEqual([["human_resources", 14]]);
    expect(find("staff")).toEqual([["human_resources", 4]]);
    expect(find("visits")).toEqual([["marketing", 1]]);
    expect(find("purchase")).toEqual([]);
  });

  it("gives nothing for ticks in a switched-off department, and keeps them", () => {
    const grants: PermissionGrants = {
      "hrms.attendance": ["read"],
      "marketing.visits": ["read"],
      "labour.attendance": ["read"],
    };
    expect(effectiveGrants(grants, ["human_resources"])).toEqual({
      "marketing.visits": ["read"],
      "labour.attendance": ["read"],
    });
    expect(grants["hrms.attendance"]).toEqual(["read"]);
  });

  it("shows a department with nothing ticked as off, and one with ticks as it was saved", () => {
    expect(shownOffDepartments({}, [])).toEqual([
      "human_resources",
      "marketing",
    ]);
    const grants: PermissionGrants = { "hrms.leaves": ["read"] };
    expect(shownOffDepartments(grants, [])).toEqual(["marketing"]);
    expect(shownOffDepartments(grants, ["human_resources"])).toEqual([
      "human_resources",
      "marketing",
    ]);
  });

  it("saves a department as off only when someone switched it off", () => {
    const visits: PermissionGrants = { "marketing.visits": ["read"] };
    // Both start off because nothing is ticked, and nobody touched them.
    const empty = shownOffDepartments({}, []);
    expect(savedOffDepartments({}, empty, empty)).toEqual([]);
    // Switched on, ticked and switched off again: its tick must stay unused.
    expect(savedOffDepartments(visits, empty, empty)).toEqual(["marketing"]);
    // Off before, or switched off here, though nothing is ticked now.
    expect(savedOffDepartments({}, empty, ["human_resources"])).toEqual([
      "marketing",
    ]);
  });

  it("shows only the columns a group uses", () => {
    expect(flagsUsed([gallery, locations])).toEqual([
      "create",
      "read",
      "update",
      "delete",
    ]);
  });
});
