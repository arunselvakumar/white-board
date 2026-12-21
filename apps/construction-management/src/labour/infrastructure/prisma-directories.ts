import type { PrismaClient } from "@repo/construction-db";

import type {
  GradeDirectory,
  LabourCategoryDirectory,
  ProjectDirectory,
  RoleDirectory,
  TeamMemberDirectory,
} from "../application/directories";

type Db = Pick<
  PrismaClient,
  | "constructionProjectsProject"
  | "constructionLabourGrade"
  | "constructionMastersLabourCategory"
  | "constructionOrganizationRole"
  | "constructionOrganizationTeamMember"
>;

function unique(ids: readonly string[]): string[] {
  return [...new Set(ids)];
}

/** Reads of other contexts' tables by id (no imports of their code). */
export class PrismaDirectories {
  constructor(private readonly db: Db) {}

  readonly projects: ProjectDirectory = {
    find: async (workspaceId, ids) => {
      if (ids.length === 0) return new Map();
      const rows = await this.db.constructionProjectsProject.findMany({
        where: { workspaceId, id: { in: unique(ids) }, deletedAt: null },
        select: { id: true, name: true },
      });
      return new Map(rows.map((row) => [row.id, row]));
    },
  };

  readonly labourCategories: LabourCategoryDirectory = {
    find: async (workspaceId, ids) => {
      if (ids.length === 0) return new Map();
      const rows = await this.db.constructionMastersLabourCategory.findMany({
        where: { workspaceId, id: { in: unique(ids) }, deletedAt: null },
        select: { id: true, name: true, disabledAt: true },
      });
      return new Map(
        rows.map((row) => [
          row.id,
          { id: row.id, name: row.name, disabled: row.disabledAt != null },
        ]),
      );
    },
  };

  readonly roles: RoleDirectory = {
    find: async (workspaceId, ids) => {
      if (ids.length === 0) return new Map();
      const rows = await this.db.constructionOrganizationRole.findMany({
        where: { workspaceId, id: { in: unique(ids) }, deletedAt: null },
        select: {
          id: true,
          name: true,
          isOwner: true,
          department: { select: { id: true, name: true, deletedAt: true } },
        },
      });
      return new Map(
        rows.map((row) => [
          row.id,
          {
            id: row.id,
            name: row.name,
            isOwner: row.isOwner,
            department:
              row.department != null && row.department.deletedAt == null
                ? { id: row.department.id, name: row.department.name }
                : null,
          },
        ]),
      );
    },
  };

  readonly grades: GradeDirectory = {
    levelsOf: async (workspaceId, gradeId) => {
      const row = await this.db.constructionLabourGrade.findFirst({
        where: { workspaceId, id: gradeId, deletedAt: null },
        select: {
          levels: { where: { deletedAt: null }, select: { id: true } },
        },
      });
      return row == null ? null : new Set(row.levels.map((level) => level.id));
    },
  };

  readonly teamMembers: TeamMemberDirectory = {
    find: async (workspaceId, ids) => {
      if (ids.length === 0) return new Map();
      const rows = await this.db.constructionOrganizationTeamMember.findMany({
        where: { workspaceId, id: { in: unique(ids) }, deletedAt: null },
        select: { id: true, name: true },
      });
      return new Map(rows.map((row) => [row.id, row]));
    },
  };
}
