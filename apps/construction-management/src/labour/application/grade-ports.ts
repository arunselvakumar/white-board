import type { AuditEvent } from "@/src/shared-kernel/audit";

import type { Grade } from "../domain/grade";

export type GradeRepository = {
  /**
   * Adds Grades with their Levels and the audit events, atomically. 409
   * `GRADE_NAME_TAKEN` when a live one has a name (any case).
   */
  insert(
    grades: readonly Grade[],
    audits: readonly AuditEvent[],
  ): Promise<void>;
  /**
   * Writes the Grade, its Levels and the audit event atomically. 409
   * `STALE_GRADE` unless the stored row still has `expectedUpdatedAt`; 409
   * `GRADE_NAME_TAKEN`; 409 `GRADE_LEVEL_IN_USE` when a Level left out has
   * live Employees on it, `GRADE_IN_USE` when a deleted Grade does.
   */
  save(
    grade: Grade,
    options: { audit: AuditEvent; expectedUpdatedAt: Date },
  ): Promise<void>;
  findById(workspaceId: string, id: string): Promise<Grade | null>;
  /** Live Grades, by name. */
  listAll(workspaceId: string): Promise<Grade[]>;
  /** Live Employees on each Grade, by Grade id; Grades with none left out. */
  employeeCounts(workspaceId: string): Promise<Map<string, number>>;
};
