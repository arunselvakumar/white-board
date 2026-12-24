import { StatusCodes } from "http-status-codes";

import type {
  OpenApiComponents,
  OpenApiOperation,
} from "@/app/api/_lib/openapi";

import { ConstructionReportingFeedSummaryResponseModel } from "@/app/api/construction/reporting/feed/summary/summary-models";

import { ConstructionProjectsProjectParamsModel } from "../../project-models";
import {
  ConstructionProjectsProjectActivityEntryResponseModel,
  ListConstructionProjectsProjectActivityRequestModel,
  ListConstructionProjectsProjectActivityResponseModel,
} from "./activity-models";

/** The Project Activity feed's models. */
export const projectActivityOpenApiComponents: OpenApiComponents = {
  ConstructionProjectsProjectActivityEntryResponseModel,
  ListConstructionProjectsProjectActivityResponseModel,
};

export const projectActivityOpenApiOperations: OpenApiOperation[] = [
  {
    method: "get",
    path: "/api/construction/projects/projects/{id}/activity",
    summary:
      "The Project's Activity: Employees added, removed and transferred in and out (a batch as one entry), each Check In and Check Out, and the changes to the Project's records the viewer may see (ADR CM-0038, CM-0044, CM-0082); 400 INVALID_CURSOR, 404 PROJECT_NOT_FOUND",
    tags: ["Construction · Projects"],
    params: ConstructionProjectsProjectParamsModel,
    query: ListConstructionProjectsProjectActivityRequestModel,
    successStatus: StatusCodes.OK,
    successDescription: "One page of the feed, 30 entries at most",
    successSchema: ListConstructionProjectsProjectActivityResponseModel,
    errors: [
      StatusCodes.BAD_REQUEST,
      StatusCodes.UNAUTHORIZED,
      StatusCodes.FORBIDDEN,
      StatusCodes.NOT_FOUND,
    ],
  },
  {
    method: "get",
    path: "/api/construction/projects/projects/{id}/activity/summary",
    summary:
      "Today beside the Project's Activity: who checked in, and how many changes and comments there were, as far as the viewer may see (ADR CM-0082 §7); 404 PROJECT_NOT_FOUND",
    tags: ["Construction · Projects"],
    params: ConstructionProjectsProjectParamsModel,
    successStatus: StatusCodes.OK,
    successDescription: "Today so far",
    successSchema: ConstructionReportingFeedSummaryResponseModel,
    errors: [
      StatusCodes.BAD_REQUEST,
      StatusCodes.UNAUTHORIZED,
      StatusCodes.FORBIDDEN,
      StatusCodes.NOT_FOUND,
    ],
  },
];
