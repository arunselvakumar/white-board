import { pendingCompanyDeletion } from "@/app/api/_lib/company-deletion-guard";
import { mapError } from "@/app/api/_lib/map-error";
import { planHasEnded } from "@/app/api/_lib/require-plan-active";
import {
  isResponse,
  requireCompanySession,
} from "@/app/api/_lib/require-session";

import type { GetConstructionLabourOwnCheckInResponseModel } from "../check-in-models";
import { checkInHandlers as handlers, toOwnResponse } from "../handlers";

export const dynamic = "force-dynamic";

/**
 * The signed-in Employee's own check-in (ADR CM-0076): whether they are in,
 * since when and where, and where they may check in. Any member may read
 * their own; no menu is needed.
 */
export async function GET(request: Request): Promise<Response> {
  try {
    const session = await requireCompanySession(request);
    if (isResponse(session)) return session;
    const { workspaceId, userId } = session;
    const [employeeId, planEnded, deletion] = await Promise.all([
      handlers.employeeOfUser(workspaceId, userId),
      planHasEnded(workspaceId),
      pendingCompanyDeletion(workspaceId),
    ]);
    const own =
      employeeId == null || planEnded || deletion != null
        ? null
        : await handlers.own(workspaceId, employeeId);
    const body: GetConstructionLabourOwnCheckInResponseModel = {
      checkIn: own == null ? null : toOwnResponse(own),
    };
    return Response.json(body);
  } catch (error) {
    return mapError(error);
  }
}
