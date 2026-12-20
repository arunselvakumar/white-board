import type {
  CheckInContext,
  CheckInDayReadModel,
  CheckInEntryReadModel,
  CheckInPersonReadModel,
  CheckInViewer,
} from "@/src/labour/application/check-in-handlers";
import { createCheckInHandlers } from "@/src/labour/infrastructure/check-in-factory";
import {
  requireAccess,
  type AccessSession,
} from "@/app/api/_lib/require-access";
import { isResponse } from "@/app/api/_lib/require-session";
import { can, type Flag, type MemberAccess } from "@/src/shared-kernel/access";
import { forbidden } from "@/src/shared-kernel/domain-error";

import type {
  ConstructionLabourCheckInDayResponseModel,
  ConstructionLabourCheckInEntryResponseModel,
  ConstructionLabourCheckInPersonResponseModel,
} from "./check-in-models";

/** One set of Check-In handlers for every route. */
export const checkInHandlers = createCheckInHandlers();

/**
 * `requireAccess` for Attendance at a place: the Project, or none (null).
 * Employees on no Project also need Employees Read, as on the company-wide
 * sheet (ADR CM-0057 §3, CM-0058).
 */
export async function requireCheckInAccess(
  request: Request,
  flag: Flag,
  projectId: string | null,
): Promise<AccessSession | Response> {
  const session = await requireAccess(request, "labour.attendance", flag, {
    projectId: projectId ?? undefined,
  });
  if (isResponse(session)) return session;
  if (projectId == null && !can(session.access, "masters.labours", "read"))
    throw forbidden(
      "PERMISSION_DENIED",
      "You do not have permission to do this. Ask the Owner to change your Permission Matrix.",
    );
  return session;
}

/** What the member may do with Check-In at the place (null: no Project). */
export function viewerOf(
  access: MemberAccess,
  projectId: string | null,
): CheckInViewer {
  const at = { projectId: projectId ?? undefined };
  return {
    canCheckIn: can(access, "labour.attendance", "create", at),
    canVoid: can(access, "labour.attendance", "delete", at),
    canVoidEmployee:
      can(access, "labour.attendance", "delete", at) &&
      can(access, "labour.attendance", "update", at),
  };
}

export function toContextResponse(context: CheckInContext & CheckInViewer) {
  return {
    now: context.now.toISOString(),
    timeZone: context.timeZone,
    today: context.today,
    siteFence: context.siteFence,
    canCheckIn: context.canCheckIn,
    canVoid: context.canVoid,
    canVoidEmployee: context.canVoidEmployee,
  };
}

export function toPersonResponse(
  person: CheckInPersonReadModel,
): ConstructionLabourCheckInPersonResponseModel {
  return {
    kind: person.kind,
    id: person.id,
    name: person.name,
    role: person.role,
    code: person.code,
    phone: person.phone,
    hasPhoto: person.hasPhoto,
    state: {
      status: person.state.status,
      since: person.state.since?.toISOString() ?? null,
    },
    entriesToday: person.entriesToday,
  };
}

export function toEntryResponse(
  entry: CheckInEntryReadModel,
): ConstructionLabourCheckInEntryResponseModel {
  return {
    id: entry.id,
    projectId: entry.projectId,
    kind: entry.kind,
    personId: entry.personId,
    personName: entry.personName,
    role: entry.role,
    action: entry.action,
    at: entry.at.toISOString(),
    date: entry.date,
    hasPhoto: entry.hasPhoto,
    location: entry.location,
    fence: entry.fence,
    metresOutside: entry.metresOutside,
    recordedBy: entry.recordedBy,
    voided:
      entry.voided == null
        ? null
        : {
            at: entry.voided.at.toISOString(),
            by: entry.voided.by,
            reason: entry.voided.reason,
          },
  };
}

export function toDayResponse(
  day: CheckInDayReadModel | null,
): ConstructionLabourCheckInDayResponseModel | null {
  return day == null ? null : { ...day };
}
