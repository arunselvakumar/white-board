import { can, type MemberAccess } from "@/src/shared-kernel/access";
import type { CalendarDate } from "@/src/shared-kernel/calendar-date";

import {
  APPROVAL_MODULE_MENUS,
  materialApprovals,
  noApprovals,
  paymentApprovals,
  type ApprovalModule,
  type MayApprove,
} from "../domain/dashboard-approvals";
import type {
  DashboardOwnIssues,
  DashboardPartyDue,
  DashboardRange,
  DashboardSource,
} from "./dashboard-ports";

const ISSUES = "tracking.issues";
const INSPECTIONS = "tracking.inspection_requests";

function mayApprove(access: MemberAccess, projectId: string): MayApprove {
  return (module: ApprovalModule) =>
    can(access, APPROVAL_MODULE_MENUS[module], "approve", { projectId });
}

/**
 * Issues the member counts (CM-803, the issue list's check): every one
 * with View all on Issues & Snags, else those they created or are assigned.
 */
async function ownIssues(
  source: Pick<DashboardSource, "memberIdOfUser">,
  access: MemberAccess,
): Promise<DashboardOwnIssues | null> {
  if (can(access, ISSUES, "view_all")) return null;
  return {
    userId: access.userId,
    memberId: await source.memberIdOfUser(access.workspaceId, access.userId),
  };
}

/**
 * The Project Dashboard's KPI tiles and Due Payments read from the
 * reporting views (ADR CM-0021 §4).
 */
export class ProjectDashboardKpis {
  constructor(private readonly source: DashboardSource) {}

  private async counts(access: MemberAccess, projectId: string) {
    const rows = await this.source.pendingApprovals(access.workspaceId, [
      projectId,
    ]);
    return rows.get(projectId) ?? noApprovals();
  }

  /** Material Approvals (CM-510); a count is null without its Approve flag. */
  async materialApprovals(access: MemberAccess, projectId: string) {
    return materialApprovals(
      await this.counts(access, projectId),
      mayApprove(access, projectId),
    );
  }

  /** Payment Approvals (CM-709); a count is null without its Approve flag. */
  async paymentApprovals(access: MemberAccess, projectId: string) {
    return paymentApprovals(
      await this.counts(access, projectId),
      mayApprove(access, projectId),
    );
  }

  /**
   * Pending Issues & Snags (open in the duration, delayed included; the
   * member's own without View all) and Pending Inspections; each null
   * without its menu's Read on the Project.
   */
  async trackingKpis(
    access: MemberAccess,
    projectId: string,
    range: DashboardRange,
  ): Promise<{
    pendingIssues: number | null;
    pendingInspections: number | null;
  }> {
    const scope = { projectId };
    const issues = can(access, ISSUES, "read", scope);
    const inspections = can(access, INSPECTIONS, "read", scope);
    if (!issues && !inspections)
      return { pendingIssues: null, pendingInspections: null };
    const { workspaceId } = access;
    const [today, own] = await Promise.all([
      this.source.today(workspaceId),
      issues ? ownIssues(this.source, access) : null,
    ]);
    const rows = await this.source.pendingTracking(workspaceId, {
      projectIds: [projectId],
      today,
      range,
      own,
    });
    const row = rows.get(projectId);
    return {
      pendingIssues: issues
        ? (row?.pendingIssues ?? 0) + (row?.delayedIssues ?? 0)
        : null,
      pendingInspections: inspections ? (row?.pendingInspections ?? 0) : null,
    };
  }

  /**
   * Due Payments (CM-709): parties with something due on bills from them
   * on the Project, as on `asOn` (the duration's last day). The route
   * gates it on Payments Read with the rest of the section.
   */
  async duePayments(
    workspaceId: string,
    projectId: string,
    asOn: CalendarDate,
  ): Promise<DashboardPartyDue[]> {
    const dues = await this.source.payableDuesOn(workspaceId, projectId, asOn);
    return dues.filter((due) => due.due > 0n);
  }
}
