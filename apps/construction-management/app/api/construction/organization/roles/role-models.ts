import { z } from "zod";

import type { RoleReadModel } from "@/src/organization/application/role-read-model";
import { ROLE_DESCRIPTION_MAX } from "@/src/organization/domain/role";
import {
  ACCESS_DEPARTMENT_KEYS,
  FLAGS,
  MENUS,
  type PermissionGrants,
} from "@/src/shared-kernel/access";

const MENU_KEYS = MENUS.map((menu) => menu.key) as [string, ...string[]];

/** `{ "<menu key>": ["create", …] }`; unsupported cells are dropped (ADR CM-0003). */
export const PermissionGrantsModel = z.partialRecord(
  z.enum(MENU_KEYS),
  z.array(z.enum(FLAGS)),
);

const DepartmentKeysModel = z.array(z.enum(ACCESS_DEPARTMENT_KEYS));

export const ROLES_PATH = "/api/construction/organization/roles";

export const ConstructionOrganizationRoleParamsModel = z.object({
  id: z.uuid(),
});

export const ConstructionOrganizationRoleResponseModel = z.object({
  id: z.uuid(),
  name: z.string(),
  description: z.string().nullable(),
  /** Copied from the seed set when the Company was created ("Default"). */
  isSeed: z.boolean(),
  isOwner: z
    .boolean()
    .describe(
      "The Owner Role (ADR CM-0062 §3), under Management: held only by the Owner's Employee; its name, Department and cells cannot change (409 ROLE_OWNER_LOCKED) and it is never deleted. The Owner can do everything whatever it holds.",
    ),
  department: z
    .object({ id: z.uuid(), name: z.string() })
    .nullable()
    .describe("The Department the Role is under, or null (ADR CM-0050)"),
  permissions: PermissionGrantsModel.describe(
    "Every cell ticked, those of a switched-off department too",
  ),
  offDepartments: DepartmentKeysModel.describe(
    "Departments this Role does not open, whatever is ticked in them (ADR CM-0072)",
  ),
  employeeCount: z
    .int()
    .nonnegative()
    .describe(
      "Live Employees on this Role (ADR CM-0055 §2, CM-0062 §1); deleting the Role is refused while any are",
    ),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export type ConstructionOrganizationRoleResponseModel = z.infer<
  typeof ConstructionOrganizationRoleResponseModel
>;

export const ListConstructionOrganizationRolesResponseModel = z.object({
  items: z.array(ConstructionOrganizationRoleResponseModel),
});

export type ListConstructionOrganizationRolesResponseModel = z.infer<
  typeof ListConstructionOrganizationRolesResponseModel
>;

/**
 * Name (unique among the Company's live Roles, ignoring case; 400
 * `ROLE_NAME_REQUIRED` / `ROLE_NAME_TOO_LONG` over 100), an optional
 * description, an optional Department and the whole matrix. Unknown menus
 * or flags are a 400; flags a menu does not support are dropped.
 */
const roleFields = {
  name: z.string().max(1000),
  description: z.string().max(ROLE_DESCRIPTION_MAX).nullish(),
  departmentId: z
    .uuid()
    .nullish()
    .describe(
      "A live Department of the Company (400 `ROLE_DEPARTMENT_NOT_FOUND` otherwise), or null for none. On update, leaving it out keeps the Role's Department (ADR CM-0050)",
    ),
  permissions: PermissionGrantsModel,
  offDepartments: DepartmentKeysModel.optional().describe(
    "Departments to switch off: their cells are kept but give nothing (ADR CM-0072). None when left out on create; on update, leaving it out keeps the Role's",
  ),
};

export const CreateConstructionOrganizationRoleRequestModel =
  z.object(roleFields);

export const UpdateConstructionOrganizationRoleRequestModel = z.object({
  ...roleFields,
  updatedAt: z.iso
    .datetime()
    .describe(
      "The `updatedAt` the screen loaded; 409 `STALE_ROLE` when someone saved the Role since",
    ),
});

export function toRoleResponse(
  role: RoleReadModel,
): ConstructionOrganizationRoleResponseModel {
  return {
    ...role,
    permissions: role.permissions satisfies PermissionGrants,
    createdAt: role.createdAt.toISOString(),
    updatedAt: role.updatedAt.toISOString(),
  };
}
