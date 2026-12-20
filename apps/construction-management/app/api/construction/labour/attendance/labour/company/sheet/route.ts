import { mapError, parseOrThrow } from "@/app/api/_lib/map-error";
import { requireAccess } from "@/app/api/_lib/require-access";
import { isResponse } from "@/app/api/_lib/require-session";

import {
  companyScope,
  labourAttendanceHandlers as handlers,
  labourFinancial,
} from "../../handlers";
import {
  GetConstructionLabourCompanyAttendanceSheetRequestModel,
  toCompanyAttendanceSheetResponse,
} from "../../labour-attendance-models";

export const dynamic = "force-dynamic";

/**
 * Every Employee's day (ADR CM-0057): a row per Employee at each Project the
 * viewer may open, and the Employees on no Project with Employees Read.
 * Needs Attendance read.
 */
export async function GET(request: Request): Promise<Response> {
  try {
    const session = await requireAccess(request, "labour.attendance", "read");
    if (isResponse(session)) return session;
    const { date } = parseOrThrow(
      GetConstructionLabourCompanyAttendanceSheetRequestModel.safeParse(
        Object.fromEntries(new URL(request.url).searchParams),
      ),
    );
    const sheet = await handlers.companySheet(
      session.workspaceId,
      companyScope(session.access),
      date,
    );
    return Response.json(
      toCompanyAttendanceSheetResponse(sheet, labourFinancial(session.access)),
    );
  } catch (error) {
    return mapError(error);
  }
}
