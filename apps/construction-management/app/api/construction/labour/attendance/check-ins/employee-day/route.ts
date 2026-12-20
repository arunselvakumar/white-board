import { mapError, parseOrThrow } from "@/app/api/_lib/map-error";
import { isResponse } from "@/app/api/_lib/require-session";

import {
  GetConstructionLabourCheckInEmployeeDayRequestModel,
  type GetConstructionLabourCheckInEmployeeDayResponseModel,
} from "../check-in-models";
import {
  checkInHandlers as handlers,
  requireCheckInAccess,
  toContextResponse,
  toEntryResponse,
  viewerOf,
} from "../handlers";

export const dynamic = "force-dynamic";

/**
 * One Employee's check-in entries of an attendance day, at a Project or
 * under none, and what may be recorded next (ADR CM-0058): the details
 * behind a row of All Employees. Needs Attendance read on the Project;
 * without one, Employees read as well.
 */
export async function GET(request: Request): Promise<Response> {
  try {
    const model = parseOrThrow(
      GetConstructionLabourCheckInEmployeeDayRequestModel.safeParse(
        Object.fromEntries(new URL(request.url).searchParams),
      ),
    );
    const projectId = model.projectId ?? null;
    const session = await requireCheckInAccess(request, "read", projectId);
    if (isResponse(session)) return session;
    const day = await handlers.employeeDay(
      session.workspaceId,
      projectId,
      model.employeeId,
      model.date,
      viewerOf(session.access, projectId),
    );
    const body: GetConstructionLabourCheckInEmployeeDayResponseModel = {
      ...toContextResponse(day),
      date: day.date,
      next: day.next,
      entries: day.entries.map(toEntryResponse),
    };
    return Response.json(body);
  } catch (error) {
    return mapError(error);
  }
}
