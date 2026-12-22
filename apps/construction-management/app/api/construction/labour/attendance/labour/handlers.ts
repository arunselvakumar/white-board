import { StatusCodes } from "http-status-codes";

import { jsonError } from "@/app/api/_lib/json-error";
import {
  requireAccess,
  type AccessSession,
} from "@/app/api/_lib/require-access";
import { isResponse } from "@/app/api/_lib/require-session";
import { visibleProjectIds } from "@/src/composition/labour-activity";
import type { CompanyAttendanceScope } from "@/src/labour/application/labour-attendance-handlers";
import { createLabourAttendanceHandlers } from "@/src/labour/infrastructure/labour-attendance-factory";
import { can, type Flag, type MemberAccess } from "@/src/shared-kernel/access";

/** One set of labour attendance handlers for every route. */
export const labourAttendanceHandlers = createLabourAttendanceHandlers();

/**
 * Wages and earned amounts need Labour (`labour.labour`) Financial, on the
 * Project when there is one.
 */
export function labourFinancial(
  access: MemberAccess,
  projectId?: string | null,
): boolean {
  return can(access, "labour.labour", "financial", {
    projectId: projectId ?? undefined,
  });
}

/**
 * `requireAccess` for the company-wide attendance page, which is in HRMS:
 * the `labour.attendance` flag, and Read on HRMS Attendance Management too
 * (ADR CM-0071). A Project's own attendance needs only the first.
 */
export async function requireCompanyAttendance(
  request: Request,
  flag: Flag,
): Promise<AccessSession | Response> {
  const session = await requireAccess(request, "labour.attendance", flag);
  if (isResponse(session)) return session;
  if (!can(session.access, "hrms.attendance", "read"))
    return jsonError(
      StatusCodes.FORBIDDEN,
      "PERMISSION_DENIED",
      "You do not have permission to do this. Ask the Owner to change your Permission Matrix.",
    );
  return session;
}

/**
 * The places a member's company-wide attendance covers (ADR CM-0057 §3):
 * the Projects they may open and, with Employees Read, the Employees on no
 * Project. `requireCompanyAttendance` checks the flags.
 */
export function companyScope(access: MemberAccess): CompanyAttendanceScope {
  return {
    projectIds: visibleProjectIds(access),
    noProject: can(access, "masters.labours", "read"),
  };
}

export function actorOf(session: {
  workspaceId: string;
  userId: string;
  role: "owner" | "member";
}) {
  return {
    workspaceId: session.workspaceId,
    userId: session.userId,
    role: session.role,
  };
}
