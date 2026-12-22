import type {
  AccessDepartment,
  PermissionGrants,
} from "@/src/shared-kernel/access";

import type { Role } from "../domain/role";

export type RoleReadModel = {
  id: string;
  name: string;
  description: string | null;
  isSeed: boolean;
  /** The Owner Role (ADR CM-0062 §3). */
  isOwner: boolean;
  /** The Department the Role is under, or none (ADR CM-0050). */
  department: { id: string; name: string } | null;
  /** The cells ticked, those of a switched-off department too. */
  permissions: PermissionGrants;
  /** Departments the Role does not open (ADR CM-0072). */
  offDepartments: AccessDepartment[];
  /** Live Employees on the Role (ADR CM-0055 §2, CM-0062 §1). */
  employeeCount: number;
  createdAt: Date;
  updatedAt: Date;
};

/** `departmentNames` holds the Company's live Departments by id. */
export function toRoleReadModel(
  role: Role,
  counts: { employees: number },
  departmentNames: ReadonlyMap<string, string>,
): RoleReadModel {
  const departmentName =
    role.departmentId == null
      ? undefined
      : departmentNames.get(role.departmentId);
  return {
    id: role.id,
    name: role.name,
    description: role.description,
    isSeed: role.isSeed,
    isOwner: role.isOwner,
    department:
      role.departmentId == null || departmentName == null
        ? null
        : { id: role.departmentId, name: departmentName },
    permissions: role.permissions.toGrants(),
    offDepartments: [...role.offDepartments],
    employeeCount: counts.employees,
    createdAt: role.createdAt,
    updatedAt: role.updatedAt,
  };
}
