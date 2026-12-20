import { visibleProjectIds } from "@/src/composition/labour-activity";
import type { CompanyAttendanceScope } from "@/src/labour/application/labour-attendance-handlers";
import { createLabourAttendanceHandlers } from "@/src/labour/infrastructure/labour-attendance-factory";
import { can, type MemberAccess } from "@/src/shared-kernel/access";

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
 * The places a member's company-wide attendance covers (ADR CM-0057 §3):
 * the Projects they may open and, with Employees Read, the Employees on no
 * Project. The route checks the `labour.attendance` flag itself.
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
