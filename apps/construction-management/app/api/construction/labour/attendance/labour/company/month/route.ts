import { mapError, parseOrThrow } from "@/app/api/_lib/map-error";
import { requireAccess } from "@/app/api/_lib/require-access";
import { isResponse } from "@/app/api/_lib/require-session";

import {
  companyScope,
  labourAttendanceHandlers as handlers,
  labourFinancial,
} from "../../handlers";
import {
  GetConstructionLabourCompanyAttendanceMonthRequestModel,
  toLabourAttendanceMonthResponse,
} from "../../labour-attendance-models";

export const dynamic = "force-dynamic";

/**
 * Every Employee's month (ADR CM-0057): Employee × day codes over the places
 * the viewer may see. A date at two places counts once, by the better
 * status. Needs Attendance read; amounts need Labour Financial.
 */
export async function GET(request: Request): Promise<Response> {
  try {
    const session = await requireAccess(request, "labour.attendance", "read");
    if (isResponse(session)) return session;
    const { month } = parseOrThrow(
      GetConstructionLabourCompanyAttendanceMonthRequestModel.safeParse(
        Object.fromEntries(new URL(request.url).searchParams),
      ),
    );
    const grid = await handlers.companyMonth(
      session.workspaceId,
      companyScope(session.access),
      month,
    );
    return Response.json(
      toLabourAttendanceMonthResponse(grid, labourFinancial(session.access)),
    );
  } catch (error) {
    return mapError(error);
  }
}
