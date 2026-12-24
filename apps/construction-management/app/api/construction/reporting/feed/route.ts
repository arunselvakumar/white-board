import { mapError, parseOrThrow } from "@/app/api/_lib/map-error";
import { requireFeedAccess } from "@/app/api/_lib/require-feed-access";
import { isResponse } from "@/app/api/_lib/require-session";
import { createFeed } from "@/src/composition/feed";

import {
  ListConstructionReportingFeedRequestModel,
  toFeedResponse,
} from "./feed-models";

export const dynamic = "force-dynamic";

const feed = createFeed();

/**
 * The Feed (ADR CM-0080, CM-0082), 30 entries a page, newest effective date
 * first, behind Feed Read and Project Read. The Owner gets everything; a
 * Member what their Role lets them view, on the Projects they are on. A
 * Project the Member is not on has no entries.
 */
export async function GET(request: Request): Promise<Response> {
  try {
    const session = await requireFeedAccess(request);
    if (isResponse(session)) return session;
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
