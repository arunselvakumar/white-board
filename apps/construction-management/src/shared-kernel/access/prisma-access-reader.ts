import type { PrismaClient } from "@repo/construction-db";

import type { MemberAccess } from "./can";
import { isSwitchedOff } from "./departments";
import { PermissionSet } from "./permission-set";
import { heldRoleIds } from "./role-ids";

/**
 * Loads one Team Member's access for a request (ADR CM-0003): what any of
 * their Roles grants (ADR CM-0070), a deleted Role nothing, and a Role
 * nothing in a department it switched off (ADR CM-0072). Read on every
 * request, so editing a Role changes access from the next one (ADR
 * CM-0030). Reads the organization context's grant tables directly, like
 * `recordAudit` writes its audit table: the matrix is part of the kernel's
 * contract.
 */
export async function loadMemberAccess(
  db: Pick<
    PrismaClient,
    | "constructionOrganizationTeamMember"
    | "constructionOrganizationRoleMenuPermission"
  >,
  session: { workspaceId: string; userId: string; role: "owner" | "member" },
): Promise<MemberAccess> {
  if (session.role === "owner")
    return {
      ...session,
      permissions: PermissionSet.everything(),
      roleIds: [],
      projectIds: new Set(),
    };
  const member = await db.constructionOrganizationTeamMember.findFirst({
    where: {
      workspaceId: session.workspaceId,
      userId: session.userId,
      status: "active",
      deletedAt: null,
    },
    select: {
      id: true,
      roleId: true,
      additionalRoleIds: true,
      projects: { select: { projectId: true } },
    },
  });
  const roleIds = member == null ? [] : heldRoleIds(member);
  const grants =
    roleIds.length === 0
      ? []
      : await db.constructionOrganizationRoleMenuPermission.findMany({
          where: {
            roleId: { in: roleIds },
            role: { workspaceId: session.workspaceId, deletedAt: null },
          },
          select: {
            menu: true,
            flags: true,
            role: { select: { offDepartments: true } },
          },
        });
  const masks: Record<string, number> = {};
  // Per Role, before they add up: another Role may have the department on.
  for (const grant of grants)
    if (!isSwitchedOff(grant.menu, grant.role.offDepartments))
      masks[grant.menu] = (masks[grant.menu] ?? 0) | grant.flags;
  return {
    ...session,
    permissions: PermissionSet.fromMasks(masks),
    roleIds,
    memberId: member?.id ?? null,
    projectIds: new Set(member?.projects.map((project) => project.projectId)),
  };
}
