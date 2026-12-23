import type {
  CheckInContext,
  CheckInDayReadModel,
  CheckInEntryReadModel,
  CheckInPersonReadModel,
  CheckInViewer,
  OwnCheckInReadModel,
} from "@/src/labour/application/check-in-handlers";
import type { CheckInPersonKind } from "@/src/labour/domain/check-in";
import { createCheckInHandlers } from "@/src/labour/infrastructure/check-in-factory";
import {
  requireAccess,
  requireSelfAccess,
  type AccessSession,
} from "@/app/api/_lib/require-access";
import {
  isResponse,
  requireCompanySession,
} from "@/app/api/_lib/require-session";
import { can, type Flag, type MemberAccess } from "@/src/shared-kernel/access";
import { forbidden } from "@/src/shared-kernel/domain-error";

import type {
  ConstructionLabourCheckInDayResponseModel,
  ConstructionLabourCheckInEntryResponseModel,
  ConstructionLabourCheckInPersonResponseModel,
  ConstructionLabourOwnCheckInResponseModel,
} from "./check-in-models";

/** One set of Check-In handlers for every route. */
export const checkInHandlers = createCheckInHandlers();

/** `own`: allowed because the person is the signed-in Employee themselves. */
export type CheckInSession = AccessSession & { own: boolean };

/**
 * `requireAccess` for Attendance at a place: the Project, or none (null).
 * Employees on no Project also need Employees Read, as on the company-wide
 * sheet (ADR CM-0057 §3, CM-0058). When `person` is the signed-in
 * Employee, reading and recording need no menu (ADR CM-0076); voiding their
 * own entry still does.
 */
export async function requireCheckInAccess(
  request: Request,
  flag: Flag,
  projectId: string | null,
  person?: { kind: CheckInPersonKind; id: string },
): Promise<CheckInSession | Response> {
  if (person?.kind === "employee" && (flag === "read" || flag === "create")) {
    const signedIn = await requireCompanySession(request);
    if (isResponse(signedIn)) return signedIn;
    const { workspaceId, userId } = signedIn;
    const self = await checkInHandlers.employeeOfUser(workspaceId, userId);
    if (self === person.id) {
      const mine = await requireSelfAccess(signedIn, flag);
      return isResponse(mine) ? mine : { ...mine, own: true };
    }
  }
  const session = await requireAccess(request, "labour.attendance", flag, {
    projectId: projectId ?? undefined,
  });
  if (isResponse(session)) return session;
  if (projectId == null && !can(session.access, "masters.labours", "read"))
    throw forbidden(
      "PERMISSION_DENIED",
      "You do not have permission to do this. Ask the Owner to change your Permission Matrix.",
    );
  return { ...session, own: false };
}

/**
 * What the member may do with Check-In at the place (null: no Project);
 * `own` when the person is themselves (ADR CM-0076).
 */
export function viewerOf(
  access: MemberAccess,
  projectId: string | null,
  own = false,
): CheckInViewer {
  const at = { projectId: projectId ?? undefined };
  return {
    canCheckIn: own || can(access, "labour.attendance", "create", at),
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

export function toOwnResponse(
  own: OwnCheckInReadModel,
): ConstructionLabourOwnCheckInResponseModel {
  return {
    employeeId: own.employeeId,
    timeZone: own.timeZone,
    state: {
      status: own.state.status,
      since: own.state.since?.toISOString() ?? null,
    },
    checkedInAt: own.checkedInAt,
    places: own.places,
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
