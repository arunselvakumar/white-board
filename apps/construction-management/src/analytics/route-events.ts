import type { LogFields } from "@repo/logging";

import type { EventName, EventProperties } from "./events";

/** The event a route sends when it answers one of `statuses`. */
export type RouteEvent = {
  name: EventName;
  statuses: readonly number[];
  /**
   * Properties from the finished log line; null when nothing worth counting
   * happened after all.
   */
  properties?: (line: LogFields) => EventProperties | null;
  /**
   * The Company the request made the caller part of, which the caller's own
   * fields cannot name: they were read as it started.
   */
  joins?: "owner" | "member";
};

const CREATED = [201] as const;
/** Changed something, with a body or without. */
const CHANGED = [200, 204] as const;

const created = (name: EventName): RouteEvent => ({ name, statuses: CREATED });

type Decision = "approved" | "rejected";

const decided = (
  document: string,
  decision: Decision,
  bulk = false,
): RouteEvent => ({
  name: "approval_decided",
  statuses: CHANGED,
  properties: () => ({ document, decision, bulk }),
});

/** `[id]/approve`, `[id]/reject`, `bulk-approve` and `bulk-reject`. */
function approvals(base: string, document: string): Record<string, RouteEvent> {
  return {
    ...singleApprovals(base, document),
    [`${base}/bulk-approve`]: decided(document, "approved", true),
    [`${base}/bulk-reject`]: decided(document, "rejected", true),
  };
}

function singleApprovals(
  base: string,
  document: string,
): Record<string, RouteEvent> {
  return {
    [`${base}/[id]/approve`]: decided(document, "approved"),
    [`${base}/[id]/reject`]: decided(document, "rejected"),
  };
}

/** Bulk Inspections skip those already decided, so none may be left. */
const inspectionsDecided = (decision: Decision): RouteEvent => ({
  name: "approval_decided",
  statuses: CHANGED,
  properties: (line) =>
    Number(line["decidedCount"] ?? 0) > 0
      ? { document: "inspection", decision, bulk: true }
      : null,
});

/** Transactions and transfers are decided together: one, the other, or both. */
function moneyDocument(line: LogFields): string {
  const transfers = Number(line["transferCount"] ?? 0);
  if (transfers === 0) return "transaction";
  return Number(line["transactionCount"] ?? 0) === 0
    ? "account_transfer"
    : "mixed";
}

const API = "/api/construction";

/**
 * Which `POST` routes send which event (ADR CM-0081 §3), by route pattern. A
 * test checks that each one exists, and that no approval is missing.
 */
export const ROUTE_EVENTS: Readonly<Record<string, RouteEvent>> = {
  // Getting started
  [`${API}/organization/companies`]: {
    ...created("company_created"),
    joins: "owner",
  },
  [`${API}/organization/join-requests/[id]/accept`]: {
    name: "join_request_accepted",
    statuses: CHANGED,
    joins: "member",
  },
  [`${API}/projects/projects`]: created("project_created"),
  [`${API}/labour/employees`]: {
    ...created("employee_added"),
    properties: () => ({ imported: false }),
  },
  // One event for the sheet, not one for each Employee. A preview answers 200.
  [`${API}/labour/employees/import`]: {
    ...created("employee_added"),
    properties: () => ({ imported: true }),
  },

  // Site work
  [`${API}/labour/attendance/labour/mark`]: {
    name: "attendance_marked",
    statuses: CHANGED,
  },
  [`${API}/labour/attendance/labour/company/mark`]: {
    name: "attendance_marked",
    statuses: CHANGED,
  },
  [`${API}/labour/attendance/vendors/record`]: {
    name: "attendance_marked",
    statuses: [...CREATED, ...CHANGED],
  },
  [`${API}/hrms/attendance/manual`]: created("attendance_marked"),
  // The same route records a check-out.
  [`${API}/labour/attendance/check-ins`]: {
    ...created("check_in_recorded"),
    properties: (line) => (line["checkAction"] === "check_in" ? {} : null),
  },
  [`${API}/hrms/attendance/check-in`]: created("check_in_recorded"),
  [`${API}/site-work/worksheets`]: created("worksheet_created"),
  [`${API}/site-work/progress-reports`]: created("progress_report_generated"),
  [`${API}/tracking/tasks`]: created("task_created"),
  [`${API}/tracking/tasks/import`]: created("task_created"),
  [`${API}/tracking/tasks/[id]/copy`]: created("task_created"),
  [`${API}/tracking/issues`]: created("issue_created"),
  [`${API}/tracking/inspections`]: created("inspection_created"),

  // Materials and money
  [`${API}/procurement/purchase-requests`]: created("purchase_request_created"),
  [`${API}/procurement/purchase-orders`]: created("purchase_order_created"),
  [`${API}/procurement/goods-receipts`]: created("goods_receipt_created"),
  [`${API}/finance/party-payments`]: created("party_payment_recorded"),
  [`${API}/labour/payments`]: created("wage_payment_recorded"),

  // Approvals
  ...approvals(`${API}/finance/other-expenses`, "other_expense"),
  ...approvals(`${API}/finance/petty-cash/vouchers`, "petty_cash_voucher"),
  ...approvals(`${API}/finance/settlements`, "settlement"),
  ...singleApprovals(`${API}/finance/transactions`, "transaction"),
  ...singleApprovals(`${API}/finance/transfers`, "account_transfer"),
  // The decision, and what was decided, are in the body.
  [`${API}/finance/transactions/bulk`]: {
    name: "approval_decided",
    statuses: CHANGED,
    properties: (line) => ({
      document: moneyDocument(line),
      decision: line["approved"] === true ? "approved" : "rejected",
      bulk: true,
    }),
  },
  ...singleApprovals(`${API}/hrms/attendance/approvals`, "attendance"),
  ...singleApprovals(`${API}/hrms/leaves`, "leave_request"),
  [`${API}/hrms/leaves/[id]/approve-cancellation`]: decided(
    "leave_cancellation",
    "approved",
  ),
  [`${API}/hrms/leaves/[id]/reject-cancellation`]: decided(
    "leave_cancellation",
    "rejected",
  ),
  [`${API}/procurement/delivery-notes/[id]/approve`]: decided(
    "delivery_note",
    "approved",
  ),
  [`${API}/procurement/delivery-notes/approve`]: decided(
    "delivery_note",
    "approved",
    true,
  ),
  ...approvals(`${API}/procurement/purchase-orders`, "purchase_order"),
  ...approvals(`${API}/procurement/purchase-requests`, "purchase_request"),
  ...singleApprovals(`${API}/procurement/transfers`, "material_transfer"),
  ...approvals(`${API}/site-work/equipment-sheets`, "equipment_sheet"),
  ...approvals(`${API}/site-work/worksheets`, "worksheet"),
  ...singleApprovals(`${API}/tracking/inspections`, "inspection"),
  [`${API}/tracking/inspections/bulk-approve`]: inspectionsDecided("approved"),
  [`${API}/tracking/inspections/bulk-reject`]: inspectionsDecided("rejected"),

  // People and reports
  [`${API}/hrms/salaries/approve`]: {
    name: "salary_approved",
    statuses: CHANGED,
  },
  [`${API}/marketing/visits`]: created("visit_created"),
  [`${API}/marketing/visits/[id]/complete`]: {
    name: "visit_completed",
    statuses: CHANGED,
  },
  [`${API}/reporting/reports`]: {
    ...created("report_generated"),
    properties: (line) => ({ kind: line["reportKind"] ?? "unknown" }),
  },

  // Billing
  [`${API}/organization/subscription/checkout`]: created("checkout_started"),
};
