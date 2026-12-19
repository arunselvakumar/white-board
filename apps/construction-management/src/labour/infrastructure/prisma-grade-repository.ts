import { Prisma, type PrismaClient } from "@repo/construction-db";

import { recordAudit, type AuditEvent } from "@/src/shared-kernel/audit";
import { conflict } from "@/src/shared-kernel/domain-error";
import { isUniqueViolation } from "@/src/shared-kernel/prisma-errors";

import {
  employeeGradeLevelNotFound,
  employeeGradeNotFound,
} from "../application/employee-handlers";
import { staleGrade } from "../application/grade-handlers";
import type { GradeRepository } from "../application/grade-ports";
import type { Employee } from "../domain/employee";
import { Grade, sortByName } from "../domain/grade";

type Tx = Prisma.TransactionClient;

const WITH_LEVELS = {
  levels: {
    where: { deletedAt: null },
    select: { id: true, name: true, experience: true },
  },
} as const satisfies Prisma.ConstructionLabourGradeInclude;

type Row = Prisma.ConstructionLabourGradeGetPayload<{
  include: typeof WITH_LEVELS;
}>;

function toGrade(row: Row): Grade {
  return Grade.reconstitute({
    id: row.id,
    workspaceId: row.workspaceId,
    name: row.name,
    description: row.description,
    levels: row.levels,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    createdBy: row.createdBy,
    updatedBy: row.updatedBy,
    deletedAt: row.deletedAt,
    deletedBy: row.deletedBy,
  });
}

function mapWriteError(error: unknown): unknown {
  if (isUniqueViolation(error))
    return conflict(
      "GRADE_NAME_TAKEN",
      "A Grade with this name already exists.",
    );
  return error;
}

function inUse(what: "Grade" | "Level", employeeCount: number) {
  return conflict(
    what === "Grade" ? "GRADE_IN_USE" : "GRADE_LEVEL_IN_USE",
    employeeCount === 1
      ? `An Employee is on this ${what}. Give them another ${what}, or none, first.`
      : `${String(employeeCount)} Employees are on this ${what}. Give them another ${what}, or none, first.`,
    { employeeCount },
  );
}

/**
 * The Grades of Employees about to be written (ADR CM-0056 §4): live ones
 * of the Company, held `FOR SHARE` until the transaction ends. Levels are
 * only written with their Grade, so its lock covers them; they are read
 * after it, to see a Grade save that was waited for.
 */
export async function guardGrades(
  tx: Tx,
  employees: readonly Employee[],
): Promise<void> {
  const chosen = employees.filter(
    (employee) => employee.details.gradeId != null,
  );
  const [first] = chosen;
  if (first == null) return;
  const { workspaceId } = first;
  const gradeIds = [
    ...new Set(chosen.map((employee) => employee.details.gradeId ?? "")),
  ].sort();
  const grades = await tx.$queryRaw<{ id: string }[]>(Prisma.sql`
    SELECT id::text AS id FROM construction_labour.grades
     WHERE workspace_id = ${workspaceId}
       AND id = ANY(${gradeIds}::uuid[])
       AND deleted_at IS NULL
     ORDER BY id
     FOR SHARE`);
  if (grades.length !== gradeIds.length) throw employeeGradeNotFound();
  const levels = new Map(
    (
      await tx.constructionLabourGradeLevel.findMany({
        where: { workspaceId, gradeId: { in: gradeIds }, deletedAt: null },
        select: { id: true, gradeId: true },
      })
    ).map((level) => [level.id, level.gradeId]),
  );
  for (const { details } of chosen)
    if (
      details.gradeLevelId != null &&
      levels.get(details.gradeLevelId) !== details.gradeId
    )
      throw employeeGradeLevelNotFound();
}

export class PrismaGradeRepository implements GradeRepository {
  constructor(private readonly db: PrismaClient) {}

  async insert(
    grades: readonly Grade[],
    audits: readonly AuditEvent[],
  ): Promise<void> {
    try {
      await this.db.$transaction(async (tx) => {
        await tx.constructionLabourGrade.createMany({
          data: grades.map((grade) => ({
            id: grade.id,
            workspaceId: grade.workspaceId,
            name: grade.name,
            description: grade.description,
            createdAt: grade.createdAt,
            updatedAt: grade.updatedAt,
            createdBy: grade.createdBy,
            updatedBy: grade.updatedBy,
          })),
        });
        await tx.constructionLabourGradeLevel.createMany({
          data: grades.flatMap((grade) =>
            grade.levels.map((level) => ({
              ...level,
              workspaceId: grade.workspaceId,
              gradeId: grade.id,
              createdAt: grade.createdAt,
            })),
          ),
        });
        for (const audit of audits) await recordAudit(tx, audit);
      });
    } catch (error) {
      throw mapWriteError(error);
    }
  }

  async save(
    grade: Grade,
    options: { audit: AuditEvent; expectedUpdatedAt: Date },
  ): Promise<void> {
    try {
      await this.db.$transaction(async (tx) => {
        // First, so it locks the row: an Employee save holding it
        // `FOR SHARE` finishes before the counts below.
        const written = await tx.constructionLabourGrade.updateMany({
          where: {
            id: grade.id,
            workspaceId: grade.workspaceId,
            updatedAt: options.expectedUpdatedAt,
            deletedAt: null,
          },
          data: {
            name: grade.name,
            description: grade.description,
            updatedAt: grade.updatedAt,
            updatedBy: grade.updatedBy,
            deletedAt: grade.deletedAt,
            deletedBy: grade.deletedBy,
          },
        });
        if (written.count === 0) throw staleGrade();
        if (grade.deletedAt != null) {
          const employeeCount = await tx.constructionLabourEmployee.count({
            where: {
              workspaceId: grade.workspaceId,
              gradeId: grade.id,
              deletedAt: null,
            },
          });
          if (employeeCount > 0) throw inUse("Grade", employeeCount);
        }
        await this.saveLevels(tx, grade);
        await recordAudit(tx, options.audit);
      });
    } catch (error) {
      throw mapWriteError(error);
    }
  }

  private async saveLevels(tx: Tx, grade: Grade): Promise<void> {
    const stored = await tx.constructionLabourGradeLevel.findMany({
      where: { gradeId: grade.id, deletedAt: null },
      select: { id: true, name: true, experience: true },
    });
    const kept = new Map(grade.levels.map((level) => [level.id, level]));
    const removed = stored
      .filter((level) => !kept.has(level.id))
      .map((level) => level.id);
    if (removed.length > 0) {
      const employeeCount = await tx.constructionLabourEmployee.count({
        where: {
          workspaceId: grade.workspaceId,
          gradeLevelId: { in: removed },
          deletedAt: null,
        },
      });
      if (employeeCount > 0) throw inUse("Level", employeeCount);
      await tx.constructionLabourGradeLevel.updateMany({
        where: { id: { in: removed } },
        data: { deletedAt: grade.updatedAt },
      });
    }
    const changed = stored.filter((level) => {
      const next = kept.get(level.id);
      return (
        next != null &&
        (next.name !== level.name || next.experience !== level.experience)
      );
    });
    // Out of the way of the unique index first, so two Levels can swap names.
    for (const level of changed)
      await tx.constructionLabourGradeLevel.update({
        where: { id: level.id },
        data: { name: level.id.slice(-20) },
      });
    for (const level of changed) {
      const next = kept.get(level.id);
      if (next != null)
        await tx.constructionLabourGradeLevel.update({
          where: { id: level.id },
          data: { name: next.name, experience: next.experience },
        });
    }
    const storedIds = new Set(stored.map((level) => level.id));
    await tx.constructionLabourGradeLevel.createMany({
      data: grade.levels
        .filter((level) => !storedIds.has(level.id))
        .map((level) => ({
          ...level,
          workspaceId: grade.workspaceId,
          gradeId: grade.id,
          createdAt: grade.updatedAt,
        })),
    });
  }

  async findById(workspaceId: string, id: string): Promise<Grade | null> {
    const row = await this.db.constructionLabourGrade.findFirst({
      where: { id, workspaceId, deletedAt: null },
      include: WITH_LEVELS,
    });
    return row == null ? null : toGrade(row);
  }

  async listAll(workspaceId: string): Promise<Grade[]> {
    const rows = await this.db.constructionLabourGrade.findMany({
      where: { workspaceId, deletedAt: null },
      include: WITH_LEVELS,
    });
    return sortByName(rows.map(toGrade));
  }

  async employeeCounts(workspaceId: string): Promise<Map<string, number>> {
    const rows = await this.db.constructionLabourEmployee.groupBy({
      by: ["gradeId"],
      where: { workspaceId, deletedAt: null, gradeId: { not: null } },
      _count: { _all: true },
    });
    return new Map(
      rows.flatMap((row) =>
        row.gradeId == null ? [] : [[row.gradeId, row._count._all] as const],
      ),
    );
  }
}
