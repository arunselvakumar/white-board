import {
  ACCESS_DEPARTMENTS,
  FLAGS,
  MENUS,
  MENU_CATEGORIES,
  departmentOfCategory,
  departmentOfMenu,
  fromMask,
  hasFlag,
  toMask,
  type AccessDepartment,
  type Flag,
  type Menu,
  type MenuCategory,
  type PermissionGrants,
} from "@/src/shared-kernel/access";

/**
 * Pure helpers behind the Permission Matrix component (ADR CM-0003). Values
 * are `PermissionGrants` (`{ menu: flags }`); every helper returns a new
 * object, keeps flags in catalogue order, never grants a cell the menu does
 * not support, and drops menus left with no flags.
 */

/** Whether every, some or none of the cells in a group are granted. */
export type GroupState = "all" | "some" | "none";

export type MatrixCategory = {
  key: MenuCategory;
  label: string;
  menus: readonly Menu[];
};

export function maskOf(grants: PermissionGrants, menu: Menu): number {
  return toMask(grants[menu.key] ?? []) & menu.supported;
}

function withMask(
  grants: PermissionGrants,
  menu: Menu,
  mask: number,
): PermissionGrants {
  const clean = mask & menu.supported;
  const next: PermissionGrants = Object.fromEntries(
    Object.entries(grants).filter(([key]) => key !== menu.key),
  );
  if (clean !== 0) next[menu.key] = fromMask(clean);
  return next;
}

export function supports(menu: Menu, flag: Flag): boolean {
  return hasFlag(menu.supported, flag);
}

/** Grants or removes one cell. */
export function toggleCell(
  grants: PermissionGrants,
  menu: Menu,
  flag: Flag,
  on: boolean,
): PermissionGrants {
  if (!supports(menu, flag)) return grants;
  const mask = maskOf(grants, menu);
  const bit = toMask([flag]);
  return withMask(grants, menu, on ? mask | bit : mask & ~bit);
}

/** One flag for every menu in the group that supports it. */
export function setColumn(
  grants: PermissionGrants,
  menus: readonly Menu[],
  flag: Flag,
  on: boolean,
): PermissionGrants {
  let next = grants;
  for (const menu of menus) next = toggleCell(next, menu, flag, on);
  return next;
}

/** Every supported cell of every menu in the group. */
export function setGroup(
  grants: PermissionGrants,
  menus: readonly Menu[],
  on: boolean,
): PermissionGrants {
  let next = grants;
  for (const menu of menus)
    next = withMask(next, menu, on ? menu.supported : 0);
  return next;
}

function stateOf(granted: number, total: number): GroupState {
  if (granted === 0) return "none";
  return granted === total ? "all" : "some";
}

/** The column's state over the menus that support the flag; null if none do. */
export function columnState(
  grants: PermissionGrants,
  menus: readonly Menu[],
  flag: Flag,
): GroupState | null {
  let total = 0;
  let granted = 0;
  for (const menu of menus) {
    if (!supports(menu, flag)) continue;
    total += 1;
    if (hasFlag(maskOf(grants, menu), flag)) granted += 1;
  }
  return total === 0 ? null : stateOf(granted, total);
}

export function supportedCount(menus: readonly Menu[]): number {
  let count = 0;
  for (const menu of menus) count += fromMask(menu.supported).length;
  return count;
}

export function grantedCount(
  grants: PermissionGrants,
  menus: readonly Menu[],
): number {
  let count = 0;
  for (const menu of menus) count += fromMask(maskOf(grants, menu)).length;
  return count;
}

export function groupState(
  grants: PermissionGrants,
  menus: readonly Menu[],
): GroupState {
  return stateOf(grantedCount(grants, menus), supportedCount(menus));
}

/** Menus whose label contains the query, ignoring case and extra spaces. */
export function filterMenus<M extends { label: string }>(
  menus: readonly M[],
  query: string,
): readonly M[] {
  const needle = query.trim().replace(/\s+/g, " ").toLowerCase();
  if (needle === "") return menus;
  return menus.filter((menu) => menu.label.toLowerCase().includes(needle));
}

/** Menus grouped in the matrix's category order; empty categories are left out. */
export function byCategory(menus: readonly Menu[]): MatrixCategory[] {
  return MENU_CATEGORIES.map((category) => ({
    key: category.key,
    label: category.label,
    menus: menus.filter((menu) => menu.category === category.key),
  })).filter((category) => category.menus.length > 0);
}

/** Manage Departments: its own row in the matrix's Departments section. */
export const MANAGE_DEPARTMENTS_MENU = "organization.departments";

const DEPARTMENTS_AFTER: MenuCategory = "project_management";

/**
 * The matrix's sections outside Departments, before and after it (ADR
 * CM-0072): the categories behind no department's switch.
 */
export function categoriesAround(menus: readonly Menu[]): {
  before: MatrixCategory[];
  after: MatrixCategory[];
} {
  const categories = byCategory(
    menus.filter((menu) => menu.key !== MANAGE_DEPARTMENTS_MENU),
  ).filter((category) => departmentOfCategory(category.key) == null);
  return {
    before: categories.filter((item) => item.key === DEPARTMENTS_AFTER),
    after: categories.filter((item) => item.key !== DEPARTMENTS_AFTER),
  };
}

export type MatrixDepartment = {
  key: AccessDepartment;
  label: string;
  groups: MatrixCategory[];
};

/**
 * Departments with the menus the search left, empty ones left out. A
 * search for the department itself finds all of it.
 */
export function matrixDepartments(query = ""): MatrixDepartment[] {
  return ACCESS_DEPARTMENTS.map((department) => {
    const named = filterMenus([{ label: department.label }], query).length > 0;
    return {
      key: department.key,
      label: department.label,
      groups: department.groups
        .map((group) => ({
          key: group.category,
          label: group.label,
          menus: filterMenus(
            MENUS.filter((menu) => menu.category === group.category),
            named || filterMenus([group], query).length > 0 ? "" : query,
          ),
        }))
        .filter((group) => group.menus.length > 0),
    };
  }).filter((department) => department.groups.length > 0);
}

export function menusOfDepartment(department: AccessDepartment): Menu[] {
  return MENUS.filter((menu) => departmentOfMenu(menu.key) === department);
}

/** What the ticks give: none in a department switched off (ADR CM-0072). */
export function effectiveGrants(
  grants: PermissionGrants,
  offDepartments: readonly AccessDepartment[],
): PermissionGrants {
  let next = grants;
  for (const department of offDepartments)
    next = setGroup(next, menusOfDepartment(department), false);
  return next;
}

/**
 * The switches as the matrix shows them: off when switched off, and also
 * when nothing is ticked inside, which opens nothing either way.
 */
export function shownOffDepartments(
  grants: PermissionGrants,
  offDepartments: readonly AccessDepartment[],
): AccessDepartment[] {
  return ACCESS_DEPARTMENTS.map((department) => department.key).filter(
    (key) =>
      offDepartments.includes(key) ||
      grantedCount(grants, menusOfDepartment(key)) === 0,
  );
}

/**
 * The switches to save. A department in `empty` was shown off only because
 * nothing was ticked in it: nobody switched it off, so it is left out while
 * it still has no ticks.
 */
export function savedOffDepartments(
  grants: PermissionGrants,
  shownOff: readonly AccessDepartment[],
  empty: readonly AccessDepartment[],
): AccessDepartment[] {
  return shownOff.filter(
    (key) =>
      !empty.includes(key) || grantedCount(grants, menusOfDepartment(key)) > 0,
  );
}

/** The flags at least one of the menus supports: the columns to show. */
export function flagsUsed(menus: readonly Menu[]): Flag[] {
  return FLAGS.filter((flag) => menus.some((menu) => supports(menu, flag)));
}
