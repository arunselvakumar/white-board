import { StatusCodes } from "http-status-codes";

import { mapError, parseOrThrow } from "@/app/api/_lib/map-error";
import { requireAccess } from "@/app/api/_lib/require-access";
import { isResponse } from "@/app/api/_lib/require-session";

import {
  ConstructionLabourGradeParamsModel,
  GRADES_MENU,
} from "../../grade-models";
import { gradeHandlers as handlers } from "../../handlers";

export const dynamic = "force-dynamic";

/** Deletes a Grade and its Levels. 409 `GRADE_IN_USE` with Employees on it. */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  try {
    const session = await requireAccess(request, GRADES_MENU, "delete");
    if (isResponse(session)) return session;
    const { id } = parseOrThrow(
      ConstructionLabourGradeParamsModel.safeParse(await context.params),
    );
    await handlers.delete({
      workspaceId: session.workspaceId,
      id,
      by: session.userId,
    });
    return new Response(null, { status: StatusCodes.NO_CONTENT });
  } catch (error) {
    return mapError(error);
  }
}
