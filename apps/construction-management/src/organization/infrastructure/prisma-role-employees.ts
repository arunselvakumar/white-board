import type { PrismaClient } from "@repo/construction-db";

import type { RoleEmployees } from "../application/role-employees";

/**
 * A plain read of `construction_labour.employees` by Role id (ADR CM-0055
 * §2): an Employee counts on every Role they hold (ADR CM-0070). The organization context imports nothing of the labour context.
 */
export function prismaRoleEmployees(db: PrismaClient): RoleEmployees {
  return {
    async counts(workspaceId) {
      const rows = await db.$queryRaw<{ roleId: string; count: number }[]>`
        SELECT held.role_id::text AS "roleId", count(*)::int AS count
        FROM construction_labour.employees e
        CROSS JOIN LATERAL unnest(e.role_id || e.additional_role_ids) AS held(role_id)
        WHERE e.workspace_id = ${workspaceId} AND e.deleted_at IS NULL
        GROUP BY held.role_id
      `;
      return new Map(rows.map((row) => [row.roleId, row.count]));
    },
  };
}
