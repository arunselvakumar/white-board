import { mapError, parseOrThrow } from "@/app/api/_lib/map-error";
import { requireAccess } from "@/app/api/_lib/require-access";
import { isResponse } from "@/app/api/_lib/require-session";

import {
  DeactivateConstructionLabourEmployeeRequestModel,
  EMPLOYEES_MENU,
  EmployeeIdParamsModel,
  toEmployeeResponse,
} from "../../employee-models";
import { employeeSignIns } from "../../handlers";

export const dynamic = "force-dynamic";

/**
 * Marks an Employee Inactive: they leave attendance pickers and cannot be
 * picked for new work; their records and sign-in stay. `leavingDate` is
 * their last day, today when it or the whole body is left out (ADR CM-0075).
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  try {
    const session = await requireAccess(request, EMPLOYEES_MENU, "update");
    if (isResponse(session)) return session;
    const { id } = parseOrThrow(
      EmployeeIdParamsModel.safeParse(await context.params),
    );
    const text = await request.text();
    const { leavingDate } = parseOrThrow(
      DeactivateConstructionLabourEmployeeRequestModel.safeParse(
        text.trim() === "" ? {} : JSON.parse(text),
      ),
    );
    const updated = await employeeSignIns.setActive({
      workspaceId: session.workspaceId,
      id,
      active: false,
      leavingDate,
      by: session.userId,
      actor: session.access,
    });
    return Response.json(toEmployeeResponse(updated, session.access));
  } catch (error) {
    return mapError(error);
  }
}
