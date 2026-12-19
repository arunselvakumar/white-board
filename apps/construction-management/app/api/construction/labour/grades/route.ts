import { StatusCodes } from "http-status-codes";

import { mapError, parseOrThrow } from "@/app/api/_lib/map-error";
import { requireAccess } from "@/app/api/_lib/require-access";
import { isResponse } from "@/app/api/_lib/require-session";

import {
  CreateConstructionLabourGradeRequestModel,
  GRADES_MENU,
  toGradeResponse,
  type ListConstructionLabourGradesResponseModel,
} from "./grade-models";
import { gradeHandlers as handlers } from "./handlers";

export const dynamic = "force-dynamic";

/** Every live Grade of the Active Company with its Levels, by name. */
export async function GET(request: Request): Promise<Response> {
  try {
    const session = await requireAccess(request, GRADES_MENU, "read");
    if (isResponse(session)) return session;
    const items = await handlers.list(session.workspaceId);
    const body: ListConstructionLabourGradesResponseModel = {
      items: items.map(toGradeResponse),
    };
    return Response.json(body);
  } catch (error) {
    return mapError(error);
  }
}

/** Adds a Grade with its Levels. 409 `GRADE_NAME_TAKEN` (any case). */
export async function POST(request: Request): Promise<Response> {
  try {
    const session = await requireAccess(request, GRADES_MENU, "create");
    if (isResponse(session)) return session;
    const model = parseOrThrow(
      CreateConstructionLabourGradeRequestModel.safeParse(await request.json()),
    );
    const created = await handlers.create({
      ...model,
      workspaceId: session.workspaceId,
      by: session.userId,
    });
    return Response.json(toGradeResponse(created), {
      status: StatusCodes.CREATED,
    });
  } catch (error) {
    return mapError(error);
  }
}
