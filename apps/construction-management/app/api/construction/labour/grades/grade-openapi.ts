import { StatusCodes } from "http-status-codes";

import type {
  OpenApiComponents,
  OpenApiOperation,
} from "@/app/api/_lib/openapi";

import {
  ConstructionLabourGradeParamsModel,
  ConstructionLabourGradeResponseModel,
  CreateConstructionLabourGradeRequestModel,
  GRADES_PATH,
  ListConstructionLabourGradesResponseModel,
  UpdateConstructionLabourGradeRequestModel,
} from "./grade-models";

const LABOUR = ["Construction · Labour"];

const SESSION_ERRORS = [StatusCodes.UNAUTHORIZED, StatusCodes.FORBIDDEN];

const ITEM = `${GRADES_PATH}/{id}`;

/** Grades and Levels (ADR CM-0056), under Employees (`masters.labours`). */
export const gradeOpenApiComponents: OpenApiComponents = {
  ConstructionLabourGradeResponseModel,
  ListConstructionLabourGradesResponseModel,
  CreateConstructionLabourGradeRequestModel,
  UpdateConstructionLabourGradeRequestModel,
};

export const gradeOpenApiOperations: OpenApiOperation[] = [
  {
    method: "get",
    path: GRADES_PATH,
    summary: "Every live Grade of the Active Company with its Levels, by name",
    tags: LABOUR,
    successStatus: StatusCodes.OK,
    successDescription: "Grades, each with how many Employees are on it",
    successSchema: ListConstructionLabourGradesResponseModel,
    errors: [...SESSION_ERRORS],
  },
  {
    method: "post",
    path: GRADES_PATH,
    summary:
      "Add a Grade with its Levels (409 GRADE_NAME_TAKEN, any case; 400 GRADE_LEVEL_DUPLICATE)",
    tags: LABOUR,
    body: CreateConstructionLabourGradeRequestModel,
    successStatus: StatusCodes.CREATED,
    successDescription: "The new Grade",
    successSchema: ConstructionLabourGradeResponseModel,
    errors: [StatusCodes.BAD_REQUEST, ...SESSION_ERRORS, StatusCodes.CONFLICT],
  },
  {
    method: "post",
    path: `${GRADES_PATH}/standard`,
    summary:
      "Add the standard grades, G1 to G8 with L1 to L4 (409 GRADES_EXIST once there are any)",
    tags: LABOUR,
    successStatus: StatusCodes.CREATED,
    successDescription: "The new Grades",
    successSchema: ListConstructionLabourGradesResponseModel,
    errors: [...SESSION_ERRORS, StatusCodes.CONFLICT],
  },
  {
    method: "post",
    path: `${ITEM}/update`,
    summary:
      "Replace a Grade's name, description and Levels (409 STALE_GRADE, GRADE_NAME_TAKEN; 409 GRADE_LEVEL_IN_USE with `{ employeeCount }` for a Level left out)",
    tags: LABOUR,
    params: ConstructionLabourGradeParamsModel,
    body: UpdateConstructionLabourGradeRequestModel,
    successStatus: StatusCodes.OK,
    successDescription: "The Grade",
    successSchema: ConstructionLabourGradeResponseModel,
    errors: [
      StatusCodes.BAD_REQUEST,
      ...SESSION_ERRORS,
      StatusCodes.NOT_FOUND,
      StatusCodes.CONFLICT,
    ],
  },
  {
    method: "post",
    path: `${ITEM}/delete`,
    summary:
      "Delete a Grade and its Levels (409 GRADE_IN_USE with `{ employeeCount }` while Employees are on it)",
    tags: LABOUR,
    params: ConstructionLabourGradeParamsModel,
    successStatus: StatusCodes.NO_CONTENT,
    successDescription: "Deleted",
    errors: [
      StatusCodes.BAD_REQUEST,
      ...SESSION_ERRORS,
      StatusCodes.NOT_FOUND,
      StatusCodes.CONFLICT,
    ],
  },
];
