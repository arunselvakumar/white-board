import { StatusCodes } from "http-status-codes";

import type {
  OpenApiComponents,
  OpenApiOperation,
} from "@/app/api/_lib/openapi";

import {
  AddConstructionReportingFeedCommentRequestModel,
  ConstructionReportingFeedCommentParamsModel,
  ListConstructionReportingFeedCommentsRequestModel,
  ListConstructionReportingFeedCommentsResponseModel,
} from "./comments/comment-models";
import { ConstructionReportingFeedCommentResponseModel } from "./entry-models";
import {
  ConstructionReportingFeedEntryResponseModel,
  ListConstructionReportingFeedRequestModel,
  ListConstructionReportingFeedResponseModel,
} from "./feed-models";
import { ConstructionReportingFeedSummaryResponseModel } from "./summary/summary-models";

/** The Feed's models. */
export const reportingFeedOpenApiComponents: OpenApiComponents = {
  ConstructionReportingFeedCommentResponseModel,
  ConstructionReportingFeedEntryResponseModel,
  ListConstructionReportingFeedResponseModel,
  ConstructionReportingFeedSummaryResponseModel,
  ListConstructionReportingFeedCommentsResponseModel,
  AddConstructionReportingFeedCommentRequestModel,
};

const TAGS = ["Construction · Reporting"];
const API = "/api/construction/reporting/feed";

export const reportingFeedOpenApiOperations: OpenApiOperation[] = [
  {
    method: "get",
    path: API,
    summary:
      "The Feed: what happened across the Company as one list, for each viewer what their Role lets them view on the Projects they are on, and for the Owner everything (ADR CM-0080, CM-0082); 400 INVALID_CURSOR",
    tags: TAGS,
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
  {
    method: "get",
    path: `${API}/summary`,
    summary:
      "Today beside the Feed: who signed in and checked in, and how many changes and comments there were, as far as the viewer may see (ADR CM-0082 §7)",
    tags: TAGS,
    successStatus: StatusCodes.OK,
    successDescription: "Today so far",
    successSchema: ConstructionReportingFeedSummaryResponseModel,
    errors: [StatusCodes.UNAUTHORIZED, StatusCodes.FORBIDDEN],
  },
  {
    method: "get",
    path: `${API}/comments`,
    summary:
      "The comments on one entry of the Feed or of a Project's Activity, oldest first (ADR CM-0082 §6); 400 INVALID_ENTRY, 404 ENTRY_NOT_FOUND for an entry the viewer does not see",
    tags: TAGS,
    query: ListConstructionReportingFeedCommentsRequestModel,
    successStatus: StatusCodes.OK,
    successDescription: "Every comment on the entry",
    successSchema: ListConstructionReportingFeedCommentsResponseModel,
    errors: [
      StatusCodes.BAD_REQUEST,
      StatusCodes.UNAUTHORIZED,
      StatusCodes.FORBIDDEN,
      StatusCodes.NOT_FOUND,
    ],
  },
  {
    method: "post",
    path: `${API}/comments`,
    summary:
      "Writes a comment under an entry the viewer sees (ADR CM-0082 §6); 400 INVALID_ENTRY, 402 PLAN_EXPIRED, 404 ENTRY_NOT_FOUND",
    tags: TAGS,
    body: AddConstructionReportingFeedCommentRequestModel,
    successStatus: StatusCodes.CREATED,
    successDescription: "The comment",
    successSchema: ConstructionReportingFeedCommentResponseModel,
    errors: [
      StatusCodes.BAD_REQUEST,
      StatusCodes.UNAUTHORIZED,
      StatusCodes.PAYMENT_REQUIRED,
      StatusCodes.FORBIDDEN,
      StatusCodes.NOT_FOUND,
    ],
  },
  {
    method: "post",
    path: `${API}/comments/{id}/delete`,
    summary:
      "Deletes a comment: whoever wrote it, or the Owner (ADR CM-0082 §6); 403 COMMENT_NOT_YOURS, 404 COMMENT_NOT_FOUND",
    tags: TAGS,
    params: ConstructionReportingFeedCommentParamsModel,
    successStatus: StatusCodes.NO_CONTENT,
    successDescription: "Deleted",
    errors: [
      StatusCodes.BAD_REQUEST,
      StatusCodes.UNAUTHORIZED,
      StatusCodes.PAYMENT_REQUIRED,
      StatusCodes.FORBIDDEN,
      StatusCodes.NOT_FOUND,
    ],
  },
];
