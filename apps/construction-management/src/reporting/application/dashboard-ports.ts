import type { CalendarDate } from "@/src/shared-kernel/calendar-date";

import type { ApprovalCounts } from "../domain/dashboard-approvals";

/** A duration, both ends counted. */
export type DashboardRange = { from: CalendarDate; to: CalendarDate };

/** Issues created by the viewer or assigned to their Team Member (no View all). */
export type DashboardOwnIssues = { userId: string; memberId: string | null };

/** One Project's row of `construction_reporting.project_pending_tracking`. */
export type PendingTracking = {
  /** Open and not delayed. */
  pendingIssues: number;
  /** Open with a due date before the Company's today. */
  delayedIssues: number;
  pendingInspections: number;
};

export type DashboardPartyType = "contractor" | "supplier" | "other_party";

/** One party's bills from it on a Project (`party_dues_on`), paise. */
export type DashboardPartyDue = {
  partyType: DashboardPartyType;
  partyId: string;
  invoiced: bigint;
  /** Allocated: money paid plus TDS. */
  paid: bigint;
  writtenOff: bigint;
  due: bigint;
  overdue: bigint;
};

/**
 * The Project Dashboard's reads of the `construction_reporting` views and of
 * the other contexts' tables it needs. The Prisma implementation is
 * `infrastructure/prisma-dashboard-source.ts`.
 */
export type DashboardSource = {
  /** The Company's today (its profile's time zone; India by default). */
  today(workspaceId: string): Promise<CalendarDate>;
  /** `project_pending_approvals` for these Projects; absent ones have none. */
  pendingApprovals(
    workspaceId: string,
    projectIds: readonly string[],
  ): Promise<Map<string, ApprovalCounts>>;
  /** `project_pending_tracking` for these Projects. */
  pendingTracking(
    workspaceId: string,
    query: {
      projectIds: readonly string[];
      today: CalendarDate;
      range: DashboardRange;
      own: DashboardOwnIssues | null;
    },
  ): Promise<Map<string, PendingTracking>>;
  /** `party_dues_on`: bills from parties on the Project, as on `asOn`. */
  payableDuesOn(
    workspaceId: string,
    projectId: string,
    asOn: CalendarDate,
  ): Promise<DashboardPartyDue[]>;
  /** The caller's Team Member in the Company, if any. */
  memberIdOfUser(workspaceId: string, userId: string): Promise<string | null>;
};
