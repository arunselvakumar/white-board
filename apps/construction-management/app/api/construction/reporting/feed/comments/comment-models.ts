import { z } from "zod";

import { FEED_COMMENT_MAX_LENGTH } from "@/src/reporting/domain/feed-comment";

import {
  ConstructionReportingFeedCommentResponseModel,
  feedEntryId,
} from "../entry-models";

export const ListConstructionReportingFeedCommentsRequestModel = z.object({
  entryId: feedEntryId,
});

export const ListConstructionReportingFeedCommentsResponseModel = z.object({
  /** Oldest first. */
  items: z.array(ConstructionReportingFeedCommentResponseModel),
});

export type ListConstructionReportingFeedCommentsResponseModel = z.infer<
  typeof ListConstructionReportingFeedCommentsResponseModel
>;

export const AddConstructionReportingFeedCommentRequestModel = z.object({
  entryId: feedEntryId,
  body: z.string().trim().min(1).max(FEED_COMMENT_MAX_LENGTH),
});

export const ConstructionReportingFeedCommentParamsModel = z.object({
  id: z.uuid(),
});
