import { mapError } from "@/app/api/_lib/map-error";
import { requireFeedAccess } from "@/app/api/_lib/require-feed-access";
import { isResponse } from "@/app/api/_lib/require-session";
import { createFeedSummary } from "@/src/composition/feed-summary";

import { toSummaryResponse } from "./summary-models";

export const dynamic = "force-dynamic";

const summary = createFeedSummary();

/**
 * Today beside the Feed (ADR CM-0082 §7): who signed in and checked in, and
 * how many changes and comments there were, counting only what the viewer's
 * Feed shows.
 */
export async function GET(request: Request): Promise<Response> {
  try {
    const session = await requireFeedAccess(request);
    if (isResponse(session)) return session;
    return Response.json(
      toSummaryResponse(await summary.today(session.access, null)),
    );
  } catch (error) {
    return mapError(error);
  }
}
