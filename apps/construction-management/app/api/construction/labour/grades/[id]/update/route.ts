import { mapError, parseOrThrow } from "@/app/api/_lib/map-error";
import { requireAccess } from "@/app/api/_lib/require-access";
import { isResponse } from "@/app/api/_lib/require-session";

import {
  ConstructionLabourGradeParamsModel,
  GRADES_MENU,
  UpdateConstructionLabourGradeRequestModel,
  toGradeResponse,
} from "../../grade-models";
import { gradeHandlers as handlers } from "../../handlers";

export const dynamic = "force-dynamic";

/**
 * Replaces a Grade's name, description and Levels. 409 `STALE_GRADE`,
 * `GRADE_NAME_TAKEN`, and `GRADE_LEVEL_IN_USE` for a Level left out while
 * Employees are on it.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  try {
    const session = await requireAccess(request, GRADES_MENU, "update");
    if (isResponse(session)) return session;
    const { id } = parseOrThrow(
      ConstructionLabourGradeParamsModel.safeParse(await context.params),
    );
    const model = parseOrThrow(
      UpdateConstructionLabourGradeRequestModel.safeParse(await request.json()),
    );
    const updated = await handlers.update({
      ...model,
      workspaceId: session.workspaceId,
      id,
      by: session.userId,
      expectedUpdatedAt: new Date(model.expectedUpdatedAt),
    });
    return Response.json(toGradeResponse(updated));
  } catch (error) {
    return mapError(error);
  }
}
