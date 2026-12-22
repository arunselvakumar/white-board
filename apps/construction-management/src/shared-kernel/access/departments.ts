import { menuByKey, type MenuCategory } from "./menus";

/**
 * The departments a Role switches on or off (ADR CM-0072), and the
 * Permission Matrix categories inside each under the name the matrix gives
 * them there. Only departments with screens of their own are here. Every
 * menu of these categories is behind its department's switch.
 */
export const ACCESS_DEPARTMENTS = [
  {
    key: "human_resources",
    label: "Human Resources",
    groups: [
      { category: "human_resources", label: "Staff" },
      { category: "hrms", label: "Attendance, leave and salary" },
    ],
  },
  {
    key: "marketing",
    label: "Marketing",
    groups: [{ category: "marketing", label: "Marketing" }],
  },
] as const satisfies readonly {
  key: string;
  label: string;
  groups: readonly { category: MenuCategory; label: string }[];
}[];

export type AccessDepartment = (typeof ACCESS_DEPARTMENTS)[number]["key"];

export const ACCESS_DEPARTMENT_KEYS = ACCESS_DEPARTMENTS.map(
  (department) => department.key,
);

/** The department a category is behind, or null: most are behind none. */
export function departmentOfCategory(
  category: MenuCategory,
): AccessDepartment | null {
  const found = ACCESS_DEPARTMENTS.find((department) =>
    department.groups.some((group) => group.category === category),
  );
  return found?.key ?? null;
}

/** The department a menu is behind, or null. */
export function departmentOfMenu(menu: string): AccessDepartment | null {
  const category = menuByKey(menu)?.category;
  return category == null ? null : departmentOfCategory(category);
}

/** Stored keys, each once and in the catalogue's order; unknown ones go. */
export function cleanDepartments(
  keys: readonly string[],
): readonly AccessDepartment[] {
  return ACCESS_DEPARTMENT_KEYS.filter((key) => keys.includes(key));
}

/** Whether a Role that switched `off` these departments loses the menu. */
export function isSwitchedOff(menu: string, off: readonly string[]): boolean {
  const department = departmentOfMenu(menu);
  return department != null && off.includes(department);
}
