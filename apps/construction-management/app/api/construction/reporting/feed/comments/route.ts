import { StatusCodes } from "http-status-codes";

import { mapError, parseOrThrow } from "@/app/api/_lib/map-error";
import { requireSelfAccess } from "@/app/api/_lib/require-access";
import {
  isResponse,
  requireCompanySession,
} from "@/app/api/_lib/require-session";
import { createFeedComments } from "@/src/composition/feed-comments";

import { toCommentResponse } from "../entry-models";
import {
  AddConstructionReportingFeedCommentRequestModel,
  ListConstructionReportingFeedCommentsRequestModel,
  type ListConstructionReportingFeedCommentsResponseModel,
} from "./comment-models";

export const dynamic = "force-dynamic";

const comments = createFeedComments();

/**
 * An entry's comments, oldest first (ADR CM-0082 §6). Whoever sees the
 * entry, on the Feed or on a Project's Activity, may read them; to anyone
 * else the entry is 404.
 */
export async function GET(request: Request): Promise<Response> {
  try {
    const company = await requireCompanySession(request);
    if (isResponse(company)) return company;
    const session = await requireSelfAccess(company, "read");
    if (isResponse(session)) return session;
    const { entryId } = parseOrThrow(
      ListConstructionReportingFeedCommentsRequestModel.safeParse(
        Object.fromEntries(new URL(request.url).searchParams),
      ),
    );
    const thread = await comments.thread(session.access, entryId);
    const body: ListConstructionReportingFeedCommentsResponseModel = {
      items: thread.map(toCommentResponse),
    };
    return Response.json(body);
  } catch (error) {
    return mapError(error);
  }
}

/** Writes a comment under an entry the viewer sees; it needs a live plan. */
export async function POST(request: Request): Promise<Response> {
  try {
    const company = await requireCompanySession(request);
    if (isResponse(company)) return company;
    const session = await requireSelfAccess(company, "create");
    if (isResponse(session)) return session;
    const model = parseOrThrow(
      AddConstructionReportingFeedCommentRequestModel.safeParse(
        await request.json(),
      ),
    );
    const comment = await comments.write(
      session.access,
      model.entryId,
      model.body,
    );
    return Response.json(toCommentResponse(comment), {
      status: StatusCodes.CREATED,
    });
  } catch (error) {
    return mapError(error);
  }
}
