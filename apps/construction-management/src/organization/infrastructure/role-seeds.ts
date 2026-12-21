import { PermissionSet, type Flag } from "@/src/shared-kernel/access";
import { newId } from "@/src/shared-kernel/ids";

import { MANAGEMENT_DEPARTMENT } from "../domain/department";
import { Role } from "../domain/role";
import seeds from "./seeds/roles.json";

type SeedFile = {
  version: number;
  roles: {
    name: string;
    description?: string | null;
    /** The system Department it starts under (ADR CM-0054, CM-0065), by name. */
    department?: string;
    /** "ALL" is every supported cell of every menu, menus added later too. */
    permissions: "ALL" | Record<string, Flag[]>;
  }[];
};

const SEEDS = seeds as SeedFile;

export const ROLE_SEED_VERSION = SEEDS.version;

/** The seed Role Add User preselects for an HRMS Team Member. */
export const HRMS_STAFF_ROLE = "HRMS Staff";

/** The seed Role every Site Engineer signs in with (ADR CM-0037). */
export const SITE_ENGINEER_ROLE = "Site Engineer";

/** The seed Roles the Labour and Vendor forms show (ADR CM-0054). */
export const LABOUR_ROLE = "Labour";
export const VENDOR_ROLE = "Vendor";

/** The seed Role Add Marketing Person preselects (ADR CM-0040 §3). */
export const MARKETING_ROLE = "Marketing";

/** The Owner Role (ADR CM-0062 §3), as the migration names it. */
export const OWNER_ROLE = "Owner";
const OWNER_ROLE_DESCRIPTION =
  "The Owner of the Company. They can do everything, whatever this Role holds.";

function permissionsOf(seed: SeedFile["roles"][number]): PermissionSet {
  return seed.permissions === "ALL"
    ? PermissionSet.everything()
    : PermissionSet.fromGrants(seed.permissions);
}

/**
 * A fresh copy of the seed Roles for one Company (ADR CM-0030 §5). A seed
 * under a Department (ADR CM-0054) takes the id of the Company's Department
 * of that name, when `departments` has it. With Management among them, the
 * Owner Role under it comes too (ADR CM-0062 §3): no cells, `isOwner`.
 */
export function seedRoles(input: {
  workspaceId: string;
  by: string;
  now: Date;
  departments?: readonly { id: string; name: string }[];
}): Role[] {
  const departmentIds = new Map(
    (input.departments ?? []).map((department) => [
      department.name,
      department.id,
    ]),
  );
  const managementId = departmentIds.get(MANAGEMENT_DEPARTMENT);
  const owner =
    managementId == null
      ? []
      : [
          Role.create({
            id: newId(input.now.getTime()),
            workspaceId: input.workspaceId,
            name: OWNER_ROLE,
            description: OWNER_ROLE_DESCRIPTION,
            departmentId: managementId,
            permissions: PermissionSet.empty(),
            isOwner: true,
            by: input.by,
            now: input.now,
          }),
        ];
  const seeded = SEEDS.roles.map((seed) =>
    Role.create({
      id: newId(input.now.getTime()),
      workspaceId: input.workspaceId,
      name: seed.name,
      description: seed.description ?? null,
      departmentId:
        seed.department == null
          ? null
          : (departmentIds.get(seed.department) ?? null),
      permissions: permissionsOf(seed),
      isSeed: true,
      by: input.by,
      now: input.now,
    }),
  );
  return [...seeded, ...owner];
}

/** The raw seed grants, for the test that every cell is a supported one. */
export function seedRoleGrants(): {
  name: string;
  grants: Record<string, Flag[]>;
}[] {
  return SEEDS.roles.flatMap((seed) =>
    seed.permissions === "ALL"
      ? []
      : [{ name: seed.name, grants: seed.permissions }],
  );
}
