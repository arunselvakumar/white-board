import type { EmployeeResponse } from "@/src/queries/employees";

type OnRole = Pick<
  EmployeeResponse,
  "employeeCode" | "projects" | "role" | "additionalRoles"
>;

/** "E-014 · Lakeview Towers, Metro Depot"; "No Project" when on none. */
export function employeeLine(employee: OnRole): string {
  const projects = employee.projects.map((project) => project.name).join(", ");
  return [employee.employeeCode, projects === "" ? "No Project" : projects]
    .filter((part) => part != null)
    .join(" · ");
}

/**
 * The other Roles of someone listed under `roleId` (ADR CM-0070): which one
 * is their main Role, or what they also do; null when it is their only one.
 */
export function otherRolesLine(
  employee: OnRole,
  roleId: string,
): string | null {
  if (employee.role.id !== roleId) return `Main role: ${employee.role.name}`;
  if (employee.additionalRoles.length === 0) return null;
  return `Also ${employee.additionalRoles.map((role) => role.name).join(", ")}`;
}
