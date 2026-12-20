import { StatusCodes } from "http-status-codes";

import { mapError, parseOrThrow } from "@/app/api/_lib/map-error";
import { requireAccess } from "@/app/api/_lib/require-access";
import { isResponse } from "@/app/api/_lib/require-session";

import {
  actorOf,
  companyScope,
  labourAttendanceHandlers as handlers,
} from "../../handlers";
import {
  ClearConstructionLabourCompanyAttendanceRequestModel,
  expectedDates,
} from "../../labour-attendance-models";

export const dynamic = "force-dynamic";

/**
 * Clears Employees' days at any of their Projects, or under none, all or
 * none (ADR CM-0057). Needs Attendance delete; the back-dated edit limit
 * applies.
 */
export async function POST(request: Request): Promise<Response> {
  try {
    const model = parseOrThrow(
      ClearConstructionLabourCompanyAttendanceRequestModel.safeParse(
        await request.json(),
      ),
    );
    const session = await requireAccess(request, "labour.attendance", "delete");
    if (isResponse(session)) return session;
    await handlers.clearCompanyDay({
      actor: actorOf(session),
      date: model.date,
      scope: companyScope(session.access),
      groups: model.groups.map((group) => ({
        ...group,
        expected: expectedDates(group.expected),
      })),
    });
    return new Response(null, { status: StatusCodes.NO_CONTENT });
  } catch (error) {
    return mapError(error);
  }
}
