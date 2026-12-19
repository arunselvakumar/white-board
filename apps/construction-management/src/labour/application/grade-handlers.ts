import type { AuditEvent } from "@/src/shared-kernel/audit";
import { conflict, notFound } from "@/src/shared-kernel/domain-error";
import { newId } from "@/src/shared-kernel/ids";

import { Grade, type GradeLevel, type GradeLevelInput } from "../domain/grade";
import { STANDARD_GRADES } from "../domain/standard-grades";
import type { GradeRepository } from "./grade-ports";

export type GradeReadModel = {
  id: string;
  name: string;
  description: string | null;
  /** By name, numbers in order. */
  levels: readonly GradeLevel[];
  /** Live Employees on the Grade, inactive ones included. */
  employeeCount: number;
  createdAt: Date;
  updatedAt: Date;
};

function toReadModel(grade: Grade, employeeCount: number): GradeReadModel {
  return {
    id: grade.id,
    name: grade.name,
    description: grade.description,
    levels: grade.levels,
    employeeCount,
    createdAt: grade.createdAt,
    updatedAt: grade.updatedAt,
  };
}

function snapshot(grade: Grade) {
  return {
    name: grade.name,
    description: grade.description,
    levels: grade.levels.map(({ name, experience }) => ({ name, experience })),
  };
}

export const staleGrade = () =>
  conflict(
    "STALE_GRADE",
    "Someone else changed this Grade after you opened it. Reload to see their changes.",
  );

/**
 * The Company's Grades and their Levels (ADR CM-0056). Routes check
 * Employees (`masters.labours`) before calling these.
 */
export class GradeHandlers {
  constructor(
    private readonly grades: GradeRepository,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  private async load(workspaceId: string, id: string): Promise<Grade> {
    const grade = await this.grades.findById(workspaceId, id);
    if (grade == null)
      throw notFound("GRADE_NOT_FOUND", "This Grade was not found.");
    return grade;
  }

  private audit(
    grade: Grade,
    by: string,
    action: string,
    before?: unknown,
  ): AuditEvent {
    return {
      workspaceId: grade.workspaceId,
      actorUserId: by,
      action,
      entityType: "grade",
      entityId: grade.id,
      before,
      after: grade.deletedAt == null ? snapshot(grade) : undefined,
    };
  }

  /** Every live Grade, by name, with how many Employees are on each. */
  async list(workspaceId: string): Promise<GradeReadModel[]> {
    const [grades, counts] = await Promise.all([
      this.grades.listAll(workspaceId),
      this.grades.employeeCounts(workspaceId),
    ]);
    return grades.map((grade) => toReadModel(grade, counts.get(grade.id) ?? 0));
  }

  /** 409 `GRADE_NAME_TAKEN`. */
  async create(input: {
    workspaceId: string;
    by: string;
    name: string;
    description?: string | null;
    levels: readonly GradeLevelInput[];
  }): Promise<GradeReadModel> {
    const now = this.clock();
    const grade = Grade.create({ ...input, id: newId(now.getTime()), now });
    await this.grades.insert(
      [grade],
      [this.audit(grade, input.by, "grade.created")],
    );
    return toReadModel(grade, 0);
  }

  /** The standard set, for a Company with no Grades; 409 `GRADES_EXIST`. */
  async addStandard(input: {
    workspaceId: string;
    by: string;
  }): Promise<GradeReadModel[]> {
    if ((await this.grades.listAll(input.workspaceId)).length > 0)
      throw conflict(
        "GRADES_EXIST",
        "The standard grades can only be added while you have none.",
      );
    const now = this.clock();
    const grades = STANDARD_GRADES.map((standard) =>
      Grade.create({ ...standard, ...input, id: newId(now.getTime()), now }),
    );
    await this.grades.insert(
      grades,
      grades.map((grade) => this.audit(grade, input.by, "grade.created")),
    );
    return grades.map((grade) => toReadModel(grade, 0));
  }

  /**
   * 409 `STALE_GRADE` when `expectedUpdatedAt` is not the stored one,
   * `GRADE_NAME_TAKEN`, and `GRADE_LEVEL_IN_USE` for a Level left out while
   * Employees are on it.
   */
  async update(input: {
    workspaceId: string;
    id: string;
    by: string;
    name: string;
    description?: string | null;
    levels: readonly GradeLevelInput[];
    expectedUpdatedAt: Date;
  }): Promise<GradeReadModel> {
    const grade = await this.load(input.workspaceId, input.id);
    const expectedUpdatedAt = grade.updatedAt;
    if (expectedUpdatedAt.getTime() !== input.expectedUpdatedAt.getTime())
      throw staleGrade();
    const before = snapshot(grade);
    grade.update({ ...input, now: this.clock() });
    await this.grades.save(grade, {
      audit: this.audit(grade, input.by, "grade.updated", before),
      expectedUpdatedAt,
    });
    const counts = await this.grades.employeeCounts(input.workspaceId);
    return toReadModel(grade, counts.get(grade.id) ?? 0);
  }

  /** 409 `GRADE_IN_USE` while live Employees are on it. */
  async delete(input: {
    workspaceId: string;
    id: string;
    by: string;
  }): Promise<void> {
    const grade = await this.load(input.workspaceId, input.id);
    const expectedUpdatedAt = grade.updatedAt;
    const before = snapshot(grade);
    grade.delete(input.by, this.clock());
    await this.grades.save(grade, {
      audit: this.audit(grade, input.by, "grade.deleted", before),
      expectedUpdatedAt,
    });
  }
}
