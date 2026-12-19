import { z } from "zod";

import type { GradeReadModel } from "@/src/labour/application/grade-handlers";
import type { MenuKey } from "@/src/shared-kernel/access";

export const GRADES_PATH = "/api/construction/labour/grades";

/** Grades follow Employees in the Permission Matrix (ADR CM-0056 §5). */
export const GRADES_MENU = "masters.labours" satisfies MenuKey;

export const ConstructionLabourGradeParamsModel = z.object({ id: z.uuid() });

export const ConstructionLabourGradeResponseModel = z.object({
  id: z.uuid(),
  name: z.string().describe("Like G7"),
  description: z.string().nullable().describe("Like Skilled worker"),
  levels: z
    .array(
      z.object({
        id: z.uuid(),
        name: z.string().describe("Like L1"),
        experience: z
          .string()
          .nullable()
          .describe("The experience it usually needs, as typed; a guide"),
      }),
    )
    .describe("By name, numbers in order"),
  employeeCount: z
    .int()
    .nonnegative()
    .describe("Live Employees on it, inactive ones included"),
  createdAt: z.iso.datetime(),
  /** Send back as `expectedUpdatedAt` when updating. */
  updatedAt: z.iso.datetime(),
});

export type ConstructionLabourGradeResponseModel = z.infer<
  typeof ConstructionLabourGradeResponseModel
>;

export const ListConstructionLabourGradesResponseModel = z.object({
  items: z.array(ConstructionLabourGradeResponseModel),
});

export type ListConstructionLabourGradesResponseModel = z.infer<
  typeof ListConstructionLabourGradesResponseModel
>;

const gradeFields = {
  name: z
    .string()
    .max(1000)
    .describe(
      "At most 20 characters, unique among the Company's live Grades ignoring case (409 GRADE_NAME_TAKEN)",
    ),
  description: z.string().max(1000).nullish(),
  levels: z
    .array(
      z.object({
        id: z
          .uuid()
          .nullish()
          .describe("A Level the Grade already has; leave out for a new one"),
        name: z.string().max(1000),
        experience: z.string().max(1000).nullish(),
      }),
    )
    .max(100)
    .describe(
      "Every Level of the Grade, at most 20, each name once; one left out on update is removed (409 GRADE_LEVEL_IN_USE while Employees are on it)",
    ),
};

export const CreateConstructionLabourGradeRequestModel = z.object(gradeFields);

export type CreateConstructionLabourGradeRequestModel = z.infer<
  typeof CreateConstructionLabourGradeRequestModel
>;

export const UpdateConstructionLabourGradeRequestModel = z.object({
  ...gradeFields,
  expectedUpdatedAt: z.iso
    .datetime()
    .describe(
      "The `updatedAt` the screen loaded; 409 `STALE_GRADE` when someone saved the Grade since",
    ),
});

export type UpdateConstructionLabourGradeRequestModel = z.infer<
  typeof UpdateConstructionLabourGradeRequestModel
>;

export function toGradeResponse(
  grade: GradeReadModel,
): ConstructionLabourGradeResponseModel {
  return {
    ...grade,
    levels: [...grade.levels],
    createdAt: grade.createdAt.toISOString(),
    updatedAt: grade.updatedAt.toISOString(),
  };
}
