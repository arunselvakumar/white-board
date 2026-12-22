/**
 * The Department and Role choices of the Employee form and list (ADR
 * CM-0055 §2): a Role is under one Department or none, and the Department
 * is read from the Role.
 */

/** The "No department" choice: Roles under no Department. */
export const NO_DEPARTMENT = "__no_department";

export type RoleOption = {
  id: string;
  name: string;
  department: { id: string; name: string } | null;
  /** The Owner Role: held by the Owner's Employee alone (ADR CM-0062 §3). */
  isOwner?: boolean;
};

export type Choice = { value: string; label: string };

/**
 * The Roles an Employee can be given: never the Owner Role, which only
 * ownership transfer moves (ADR CM-0062 §3).
 */
export function pickableRoles<T extends RoleOption>(roles: readonly T[]): T[] {
  return roles.filter((role) => role.isOwner !== true);
}

/**
 * The Company's live Departments by name, then "No department" when a live
 * Role is under none. A Department whose only Roles are the Owner Role
 * (Management, ADR CM-0062 §3) offers nothing to pick, so it is left out.
 */
export function departmentChoices(
  departments: readonly { id: string; name: string }[],
  roles: readonly RoleOption[],
): Choice[] {
  const ownerOnly = new Set(
    roles
      .filter((role) => role.isOwner === true && role.department != null)
      .map((role) => role.department?.id),
  );
  for (const role of pickableRoles(roles))
    if (role.department != null) ownerOnly.delete(role.department.id);
  const choices = [...departments]
    .filter((department) => !ownerOnly.has(department.id))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((department) => ({ value: department.id, label: department.name }));
  if (pickableRoles(roles).some((role) => role.department == null))
    choices.push({ value: NO_DEPARTMENT, label: "No department" });
  return choices;
}

/**
 * The live Roles under a Department choice, by name. Pass `pickableRoles`
 * where a Role is given, so the Owner Role is never offered.
 */
export function rolesUnder(
  roles: readonly RoleOption[],
  departmentId: string,
): RoleOption[] {
  if (departmentId === "") return [];
  return roles
    .filter((role) =>
      departmentId === NO_DEPARTMENT
        ? role.department == null
        : role.department?.id === departmentId,
    )
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Where Add Employee starts: Project and Execution → Labour (ADR CM-0065),
 * the most common case; blank when the Company renamed the Role, deleted it
 * or moved it to another Department.
 */
export function defaultRoleAssignment(roles: readonly RoleOption[]): {
  departmentId: string;
  roleId: string;
} {
  const labour = roles.find(
    (role) =>
      role.name.toLowerCase() === "labour" &&
      role.department?.name.toLowerCase() === "project and execution",
  );
  if (labour?.department == null) return { departmentId: "", roleId: "" };
  return { departmentId: labour.department.id, roleId: labour.id };
}

/** Every Role an Employee holds, the main one first (ADR CM-0070). */
export function rolesOf<T>(employee: {
  role: T;
  additionalRoles: readonly T[];
}): T[] {
  return [employee.role, ...employee.additionalRoles];
}

export function roleNamesOf(employee: {
  role: { name: string };
  additionalRoles: readonly { name: string }[];
}): string[] {
  return rolesOf(employee).map((role) => role.name);
}

const LIST = new Intl.ListFormat("en-IN", { type: "conjunction" });

/** "the Labour Role", or "the Safety Engineer and Site Engineer Roles". */
export function rolePhrase(names: readonly string[]): string {
  return `the ${LIST.format(names)} ${names.length === 1 ? "Role" : "Roles"}`;
}

/** Which of `others` repeat the main Role or one before them, from 0. */
export function repeatedRoles(
  roleId: string,
  others: readonly { roleId: string }[],
): number[] {
  const chosen = new Set([roleId]);
  return others.flatMap((other, index) => {
    if (other.roleId === "") return [];
    if (chosen.has(other.roleId)) return [index];
    chosen.add(other.roleId);
    return [];
  });
}
