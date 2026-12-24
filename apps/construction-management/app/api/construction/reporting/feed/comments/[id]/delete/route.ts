import { StatusCodes } from "http-status-codes";

import { mapError, parseOrThrow } from "@/app/api/_lib/map-error";
import { requireSelfAccess } from "@/app/api/_lib/require-access";
import {
  isResponse,
  requireCompanySession,
} from "@/app/api/_lib/require-session";
import { createFeedComments } from "@/src/composition/feed-comments";

import { ConstructionReportingFeedCommentParamsModel } from "../../comment-models";

export const dynamic = "force-dynamic";

const comments = createFeedComments();

/** Deletes a comment: whoever wrote it, or the Owner (ADR CM-0082 §6). */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  try {
    const company = await requireCompanySession(request);
    if (isResponse(company)) return company;
    const session = await requireSelfAccess(company, "delete");
    if (isResponse(session)) return session;
    const { id } = parseOrThrow(
      ConstructionReportingFeedCommentParamsModel.safeParse(
        await context.params,
      ),
    );
    await comments.delete(session.access, id);
    return new Response(null, { status: StatusCodes.NO_CONTENT });
  } catch (error) {
    return mapError(error);
  }
}
