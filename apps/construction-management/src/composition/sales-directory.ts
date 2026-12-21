import type {
  SalesDirectory,
  SalesMemberFacts,
  SalesTx,
} from "@/src/sales/application/ports";
import {
  fillDeletedUserNames,
  userNamesInCompany,
} from "@/src/shared-kernel/user-names";

const unique = (ids: readonly string[]): string[] => [...new Set(ids)];

const MEMBER_SELECT = {
  id: true,
  userId: true,
  name: true,
  mobile: true,
  isOwner: true,
  status: true,
  deletedAt: true,
  projects: { select: { projectId: true } },
} as const;

type MemberRow = {
  id: string;
  userId: string | null;
  name: string;
  mobile: string | null;
  isOwner: boolean;
  status: string;
  deletedAt: Date | null;
  projects: { projectId: string }[];
};

function toMember(row: MemberRow, projectId: string): SalesMemberFacts {
  return {
    id: row.id,
    userId: row.userId,
    name: row.name,
    mobile: row.mobile,
    isOwner: row.isOwner,
    active: row.status === "active" && row.deletedAt == null,
    onProject:
      row.isOwner || row.projects.some((item) => item.projectId === projectId),
  };
}

/**
 * What sales reads from projects and organization (ADR CM-0022), by table.
 * Lives in composition because it crosses contexts; sales only sees the
 * `SalesDirectory` port.
 */
export const salesDirectory: SalesDirectory = {
  async project(db, workspaceId, projectId) {
    const row = await db.constructionProjectsProject.findFirst({
      where: { id: projectId, workspaceId, deletedAt: null },
      select: { id: true, name: true },
    });
    return row;
  },

  async members(db, workspaceId, projectId, memberIds) {
    if (memberIds.length === 0) return new Map();
    const rows = await db.constructionOrganizationTeamMember.findMany({
      where: { workspaceId, id: { in: unique(memberIds) } },
      select: MEMBER_SELECT,
    });
    return new Map(rows.map((row) => [row.id, toMember(row, projectId)]));
  },

  async membersOnProject(db, workspaceId, projectId) {
    const rows = await db.constructionOrganizationTeamMember.findMany({
      where: {
        workspaceId,
        deletedAt: null,
        status: "active",
        OR: [{ isOwner: true }, { projects: { some: { projectId } } }],
      },
      select: MEMBER_SELECT,
      orderBy: [{ isOwner: "desc" }, { name: "asc" }],
    });
    return rows.map((row) => toMember(row, projectId));
  },

  async memberOfUser(db, workspaceId, userId, projectId) {
    const row = await db.constructionOrganizationTeamMember.findFirst({
      where: { workspaceId, userId, deletedAt: null },
      select: MEMBER_SELECT,
    });
    return row == null ? null : toMember(row, projectId);
  },

  async userNames(db: SalesTx, workspaceId, userIds) {
    const names = await userNamesInCompany(db, workspaceId, userIds);
    return fillDeletedUserNames(db, userIds, names);
  },
};
