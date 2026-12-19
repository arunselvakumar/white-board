import { StatusCodes } from "http-status-codes";

import { mapError } from "@/app/api/_lib/map-error";
import { requireAccess } from "@/app/api/_lib/require-access";
import { isResponse } from "@/app/api/_lib/require-session";

import {
  GRADES_MENU,
  toGradeResponse,
  type ListConstructionLabourGradesResponseModel,
} from "../grade-models";
import { gradeHandlers as handlers } from "../handlers";

export const dynamic = "force-dynamic";

/**
 * Adds the standard grades, G1 to G8 with L1 to L4 (ADR CM-0056 §1). 409
 * `GRADES_EXIST` once the Company has any.
 */
export async function POST(request: Request): Promise<Response> {
  try {
    const session = await requireAccess(request, GRADES_MENU, "create");
    if (isResponse(session)) return session;
    const items = await handlers.addStandard({
      workspaceId: session.workspaceId,
      by: session.userId,
    });
    const body: ListConstructionLabourGradesResponseModel = {
      items: items.map(toGradeResponse),
    };
    return Response.json(body, { status: StatusCodes.CREATED });
  } catch (error) {
    return mapError(error);
  }
}
