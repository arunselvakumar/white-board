import { mapError, parseOrThrow } from "@/app/api/_lib/map-error";
import { requireAccess } from "@/app/api/_lib/require-access";
import { isResponse } from "@/app/api/_lib/require-session";
import { toSummaryResponse } from "@/app/api/construction/reporting/feed/summary/summary-models";
import { createFeedSummary } from "@/src/composition/feed-summary";
import { createProjectActivity } from "@/src/composition/project-activity";

import { ConstructionProjectsProjectParamsModel } from "../../../project-models";

export const dynamic = "force-dynamic";

const summary = createFeedSummary();
const activity = createProjectActivity();

/**
 * Today beside the Project's Activity (ADR CM-0082 §7): who checked in, and
 * how many changes and comments there were. 404 as the Activity itself.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  try {
    const session = await requireAccess(request, "projects.project", "read");
    if (isResponse(session)) return session;
    const { id } = parseOrThrow(
      ConstructionProjectsProjectParamsModel.safeParse(await context.params),
    );
    await activity.assertVisible(session.access, id);
    return Response.json(
      toSummaryResponse(await summary.today(session.access, id)),
    );
  } catch (error) {
    return mapError(error);
  }
}
