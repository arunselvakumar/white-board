import { StatusCodes } from "http-status-codes";

import { jsonError } from "@/app/api/_lib/json-error";
import { mapError, parseOrThrow } from "@/app/api/_lib/map-error";
import { requireAccess } from "@/app/api/_lib/require-access";
import { isResponse } from "@/app/api/_lib/require-session";
import { can } from "@/src/shared-kernel/access";

import {
  actorOf,
  companyScope,
  labourAttendanceHandlers as handlers,
  labourFinancial,
} from "../../handlers";
import {
  ConstructionLabourEmployeeAttendanceParamsModel,
  SetConstructionLabourEmployeeAttendancePaidLeaveRequestModel,
  toLabourAttendanceDayResponse,
} from "../../labour-attendance-models";

export const dynamic = "force-dynamic";

/**
 * "Mark Paid Leave": toggles Paid Leave on an On Leave day and
 * reposts its ledger entries; the snapshot wage stays. Needs Attendance
 * update on the day's Project. A day under none also needs what the
 * company-wide page needs for it (`companyScope`, ADR CM-0071). The
 * back-dated edit limit applies.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  try {
    const { id } = parseOrThrow(
      ConstructionLabourEmployeeAttendanceParamsModel.safeParse(
        await context.params,
      ),
    );
    const model = parseOrThrow(
      SetConstructionLabourEmployeeAttendancePaidLeaveRequestModel.safeParse(
        await request.json(),
      ),
    );
    const session = await requireAccess(request, "labour.attendance", "update");
    if (isResponse(session)) return session;
    const projectId = await handlers.projectOf(session.workspaceId, id);
    const allowed =
      projectId == null
        ? companyScope(session.access).noProject
        : can(session.access, "labour.attendance", "update", { projectId });
    if (!allowed)
      return jsonError(
        StatusCodes.FORBIDDEN,
        "PERMISSION_DENIED",
        "You do not have permission to do this. Ask the Owner to change your Permission Matrix.",
      );
    const day = await handlers.setPaidLeave({
      actor: actorOf(session),
      attendanceId: id,
      isPaidLeave: model.isPaidLeave,
      expectedUpdatedAt: new Date(model.expectedUpdatedAt),
    });
    return Response.json(
      toLabourAttendanceDayResponse(
        day,
        labourFinancial(session.access, projectId),
      ),
    );
  } catch (error) {
    return mapError(error);
  }
}
