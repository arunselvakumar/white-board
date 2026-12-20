import { mapError, parseOrThrow } from "@/app/api/_lib/map-error";
import { requireAccess } from "@/app/api/_lib/require-access";
import { isResponse } from "@/app/api/_lib/require-session";
import { can } from "@/src/shared-kernel/access";

import {
  actorOf,
  companyScope,
  labourAttendanceHandlers as handlers,
} from "../../handlers";
import {
  expectedDates,
  MarkConstructionLabourCompanyAttendanceRequestModel,
  type MarkConstructionLabourCompanyAttendanceResponseModel,
} from "../../labour-attendance-models";

export const dynamic = "force-dynamic";

/**
 * Marks Employees at any of their Projects, or under none, in one
 * transaction (ADR CM-0057). The rules of a Project's mark apply to each
 * group; an error about a row names its Employee and Project.
 */
export async function POST(request: Request): Promise<Response> {
  try {
    const model = parseOrThrow(
      MarkConstructionLabourCompanyAttendanceRequestModel.safeParse(
        await request.json(),
      ),
    );
    const groups = model.groups.map((group) => ({
      ...group,
      expected: expectedDates(group.expected),
    }));
    const session = await requireAccess(
      request,
      "labour.attendance",
      groups.some((group) => Object.keys(group.expected).length > 0)
        ? "update"
        : "create",
    );
    if (isResponse(session)) return session;
    const saved = await handlers.markCompanyDay({
      actor: actorOf(session),
      date: model.date,
      scope: companyScope(session.access),
      groups,
      canCreate: can(session.access, "labour.attendance", "create"),
      canEdit: can(session.access, "labour.attendance", "update"),
    });
    const body: MarkConstructionLabourCompanyAttendanceResponseModel = {
      saved,
    };
    return Response.json(body);
  } catch (error) {
    return mapError(error);
  }
}
