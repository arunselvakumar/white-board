import { StatusCodes } from "http-status-codes";

import { jsonError } from "@/app/api/_lib/json-error";
import { mapError, parseOrThrow } from "@/app/api/_lib/map-error";
import { requireAccess } from "@/app/api/_lib/require-access";
import { isResponse } from "@/app/api/_lib/require-session";
import { createFeed } from "@/src/composition/feed";
import { can } from "@/src/shared-kernel/access";

import {
  ListConstructionReportingFeedRequestModel,
  toFeedResponse,
} from "./feed-models";

export const dynamic = "force-dynamic";

const feed = createFeed();

/**
 * The Feed (ADR CM-0080), 30 entries a page, newest effective date first,
 * behind Feed Read and Project Read. A Member gets the Activity of the
 * Projects they are on; the Owner every Project's and every recorded change.
 * A Project the Member is not on has no entries.
 */
export async function GET(request: Request): Promise<Response> {
  try {
    const session = await requireAccess(request, "reporting.feed", "read");
    if (isResponse(session)) return session;
    if (!can(session.access, "projects.project", "read"))
      return jsonError(
        StatusCodes.FORBIDDEN,
        "PERMISSION_DENIED",
        "The Feed shows your Projects' Activity. Ask the Owner for View on Project.",
      );
    const query = parseOrThrow(
      ListConstructionReportingFeedRequestModel.safeParse(
        Object.fromEntries(new URL(request.url).searchParams),
      ),
    );
    const page = await feed.feed(session.access, {
      type: query.type,
      projectId: query.projectId ?? null,
      from: query.from ?? null,
      to: query.to ?? null,
      cursor: query.cursor ?? null,
    });
    return Response.json(toFeedResponse(page));
  } catch (error) {
    return mapError(error);
  }
}
