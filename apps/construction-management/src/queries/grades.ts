import {
  queryOptions,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";

import type {
  ConstructionLabourGradeResponseModel,
  CreateConstructionLabourGradeRequestModel,
  ListConstructionLabourGradesResponseModel,
} from "@/app/api/construction/labour/grades/grade-models";

import { EMPLOYEES_KEY } from "./employees";
import { apiJson } from "./http";

const BASE = "/api/construction/labour/grades";

export type GradeItem = ConstructionLabourGradeResponseModel;
export type GradeInput = CreateConstructionLabourGradeRequestModel;

const GRADES_KEY = ["labour", "grades"] as const;

/** Every live Grade of the Company with its Levels, by name (ADR CM-0056). */
export const gradesQuery = queryOptions({
  queryKey: [...GRADES_KEY, "list"],
  queryFn: () => apiJson<ListConstructionLabourGradesResponseModel>(BASE),
});

export type GradeCommand =
  | { kind: "create"; grade: GradeInput }
  | { kind: "update"; id: string; grade: GradeInput; expectedUpdatedAt: string }
  | { kind: "delete"; id: string }
  | { kind: "standard" };

function post(url: string, body?: unknown): Promise<unknown> {
  return apiJson<unknown>(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body ?? {}),
  });
}

function runGradeCommand(command: GradeCommand): Promise<unknown> {
  switch (command.kind) {
    case "create":
      return post(BASE, command.grade);
    case "update":
      return post(`${BASE}/${encodeURIComponent(command.id)}/update`, {
        ...command.grade,
        expectedUpdatedAt: command.expectedUpdatedAt,
      });
    case "delete":
      return post(`${BASE}/${encodeURIComponent(command.id)}/delete`);
    case "standard":
      return post(`${BASE}/standard`);
  }
}

/** Add, edit and delete a Grade; Employees show its new name at once. */
export function useGradeCommand() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: runGradeCommand,
    onSettled: () =>
      Promise.all(
        [GRADES_KEY, EMPLOYEES_KEY].map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      ),
  });
}

/** `G7-L1`, or `G7` for a Grade alone (ADR CM-0056 §2). */
export function gradeText(
  grade: { name: string } | null,
  level: { name: string } | null,
): string | null {
  if (grade == null) return null;
  return level == null ? grade.name : `${grade.name}-${level.name}`;
}
