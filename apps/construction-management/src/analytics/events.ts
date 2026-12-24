/**
 * The product analytics events (ADR CM-0081 §2). A new one is added to the
 * ADR's list with the question it answers.
 */
export type EventName =
  // Getting started
  | "user_signed_up"
  | "company_created"
  | "project_created"
  | "employee_added"
  | "join_request_accepted"
  // Site work
  | "attendance_marked"
  | "check_in_recorded"
  | "worksheet_created"
  | "progress_report_generated"
  | "task_created"
  | "issue_created"
  | "inspection_created"
  // Materials and money
  | "purchase_request_created"
  | "purchase_order_created"
  | "goods_receipt_created"
  | "party_payment_recorded"
  | "wage_payment_recorded"
  // Approvals
  | "approval_decided"
  // People and reports
  | "salary_approved"
  | "visit_created"
  | "visit_completed"
  | "report_generated"
  // Billing
  | "checkout_started"
  | "subscription_paid"
  | "plan_limit_hit";

/** Ids, counts, flags and fixed words; nothing a person typed (§5). */
export type EventProperties = Record<string, string | number | boolean>;

export type AnalyticsEvent = {
  name: EventName;
  userId: string;
  /** Null only for `user_signed_up`: a new User has no Company yet. */
  company: { id: string; role: string | null } | null;
  properties: EventProperties;
};
