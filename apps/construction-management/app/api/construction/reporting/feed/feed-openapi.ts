import { StatusCodes } from "http-status-codes";

import type {
  OpenApiComponents,
  OpenApiOperation,
} from "@/app/api/_lib/openapi";

import {
  ConstructionReportingFeedEntryResponseModel,
  ListConstructionReportingFeedRequestModel,
  ListConstructionReportingFeedResponseModel,
} from "./feed-models";

/** The Feed's models. */
export const reportingFeedOpenApiComponents: OpenApiComponents = {
  ConstructionReportingFeedEntryResponseModel,
  ListConstructionReportingFeedResponseModel,
};

export const reportingFeedOpenApiOperations: OpenApiOperation[] = [
  {
    method: "get",
    path: "/api/construction/reporting/feed",
    summary:
      "The Feed: the Activity of every Project the Member is on as one list; for the Owner every Project's and every recorded change (ADR CM-0080); 400 INVALID_CURSOR",
    tags: ["Construction · Reporting"],
    query: ListConstructionReportingFeedRequestModel,
    successStatus: StatusCodes.OK,
    successDescription: "One page of the feed, 30 entries at most",
    successSchema: ListConstructionReportingFeedResponseModel,
    errors: [
      StatusCodes.BAD_REQUEST,
      StatusCodes.UNAUTHORIZED,
      StatusCodes.FORBIDDEN,
    ],
  },
];
