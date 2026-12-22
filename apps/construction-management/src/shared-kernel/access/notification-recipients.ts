import type { PrismaClient } from "@repo/construction-db";

import { isSwitchedOff } from "./departments";
import { flagBit, type Flag } from "./flags";
import { menuByKey, type MenuKey } from "./menus";
import { heldRoleIds } from "./role-ids";

type Db = Pick<PrismaClient, "constructionOrganizationTeamMember">;
type GrantsDb = Db &
  Pick<PrismaClient, "constructionOrganizationRoleMenuPermission">;

export type NotificationRecipientsQuery = {
  workspaceId: string;
  menu: MenuKey;
  /** The flag the event needs besides Notification: `approve` or `read`. */
  flag: Flag;
  /** For a Project-scoped menu: only members assigned to this Project. */
  projectId?: string | null;
  /** The person whose action raised the event; never notified of it. */
  exceptUserId?: string | null;
  /**
   * Direct recipients (assignees, the creator): only these users are
   * considered, and they still need the flags (ADR CM-0021 §6). Absent:
   * every member of the Company.
   */
  among?: readonly string[];
  /**
   * Only the Owner: for actions the matrix cannot grant anyone else, such
   * as a Store's supplier invoices (`canOnPlace` in finance).
   */
  ownerOnly?: boolean;
};

/**
 * Who may receive a module's notification (ADR CM-0021 §6): the active
 * Team Members with a User who hold the menu's Notification flag and
 * `flag`, and — when the menu is Project-scoped and a Project is given —
 * are assigned to that Project, never `exceptUserId`. The Owner passes the
 * matrix and the assignment check, as in `can()`. A flag counts
 * from any of the member's Roles (ADR CM-0030, CM-0070) that has the
 * menu's department on (ADR CM-0072). Reads the organization context's grant
 * tables directly, like `loadMemberAccess`.
 */
export async function notificationRecipients(
  db: GrantsDb,
  query: NotificationRecipientsQuery,
): Promise<string[]> {
  const definition = menuByKey(query.menu);
  if (definition == null) return [];
  if (query.among?.length === 0) return [];
  const needsProject = definition.projectScoped && query.projectId != null;
  const needed = flagBit("notification") | flagBit(query.flag);
  const members = await db.constructionOrganizationTeamMember.findMany({
    where: {
      workspaceId: query.workspaceId,
      status: "active",
      deletedAt: null,
      userId:
        query.among == null ? { not: null } : { in: [...new Set(query.among)] },
    },
    select: {
      userId: true,
      isOwner: true,
      roleId: true,
      additionalRoleIds: true,
      projects: {
        where: { projectId: query.projectId ?? "" },
        select: { projectId: true },
        take: 1,
      },
    },
  });
  const grants = await db.constructionOrganizationRoleMenuPermission.findMany({
    where: {
      workspaceId: query.workspaceId,
      menu: query.menu,
      role: { deletedAt: null },
    },
    select: {
      roleId: true,
      flags: true,
      role: { select: { offDepartments: true } },
    },
  });
  const flagsOf = new Map(
    grants
      .filter((grant) => !isSwitchedOff(query.menu, grant.role.offDepartments))
      .map((grant) => [grant.roleId, grant.flags]),
  );
  const recipients = new Set<string>();
  for (const member of members) {
    if (member.userId == null || member.userId === query.exceptUserId) continue;
    if (query.ownerOnly === true && !member.isOwner) continue;
    if (!member.isOwner) {
      const mask = heldRoleIds(member).reduce(
        (sum, roleId) => sum | (flagsOf.get(roleId) ?? 0),
        0,
      );
      if ((mask & needed) !== needed) continue;
      if (needsProject && member.projects.length === 0) continue;
    }
    recipients.add(member.userId);
  }
  return [...recipients];
}

/**
 * The User ids of active Team Members ("assigned to you" events name
 * Team Members); members without a User, left or deleted are dropped.
 */
export async function userIdsOfTeamMembers(
  db: Db,
  workspaceId: string,
  memberIds: readonly string[],
): Promise<string[]> {
  if (memberIds.length === 0) return [];
  const members = await db.constructionOrganizationTeamMember.findMany({
    where: {
      workspaceId,
      id: { in: [...new Set(memberIds)] },
      status: "active",
      deletedAt: null,
      userId: { not: null },
    },
    select: { userId: true },
  });
  return [
    ...new Set(
      members.flatMap((member) =>
        member.userId == null ? [] : [member.userId],
      ),
    ),
  ];
}
