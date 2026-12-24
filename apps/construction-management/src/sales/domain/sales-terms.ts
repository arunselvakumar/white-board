/**
 * The sales context's fixed words (ADR CM-0022), in the order screens show
 * them. Values match the `construction_sales` enums.
 */

export const INTEREST_TYPES = ["hot", "warm", "cold"] as const;
export type InterestType = (typeof INTEREST_TYPES)[number];
export const INTEREST_TYPE_LABELS: Record<InterestType, string> = {
  hot: "Hot",
  warm: "Warm",
  cold: "Cold",
};

export const INQUIRY_STATUSES = ["open", "converted", "lost"] as const;
export type InquiryStatus = (typeof INQUIRY_STATUSES)[number];
export const INQUIRY_STATUS_LABELS: Record<InquiryStatus, string> = {
  open: "Open",
  converted: "Converted",
  lost: "Lost",
};

/** The list's next follow-up filter (CM-0022 §4). Derived, never stored. */
export const FOLLOW_UP_DUES = ["overdue", "today", "upcoming", "none"] as const;
export type FollowUpDue = (typeof FOLLOW_UP_DUES)[number];
export const FOLLOW_UP_DUE_LABELS: Record<FollowUpDue, string> = {
  overdue: "Overdue",
  today: "Today",
  upcoming: "Upcoming",
  none: "No follow-up",
};

export const INQUIRY_EVENT_TYPES = [
  "created",
  "assigned",
  "lead_owner_changed",
  "stage_moved",
  "converted",
  "lost",
  "reopened",
] as const;
export type InquiryEventType = (typeof INQUIRY_EVENT_TYPES)[number];

export const FOLLOW_UP_ACTIVITIES = [
  "call",
  "site_visit",
  "meeting",
  "whatsapp",
  "email",
  "other",
] as const;
export type FollowUpActivity = (typeof FOLLOW_UP_ACTIVITIES)[number];
export const FOLLOW_UP_ACTIVITY_LABELS: Record<FollowUpActivity, string> = {
  call: "Call",
  site_visit: "Site visit",
  meeting: "Meeting",
  whatsapp: "WhatsApp",
  email: "Email",
  other: "Other",
};

export const INQUIRY_TASK_STATUSES = ["open", "done"] as const;
export type InquiryTaskStatus = (typeof INQUIRY_TASK_STATUSES)[number];

/** `actor_user_id` of history rows the system wrote. */
export const SYSTEM_ACTOR = "system";

/** Field limits shared by forms, imports and the HTTP models. */
export const SALES_LIMITS = {
  listName: 60,
  name: 120,
  unitType: 60,
  occupation: 120,
  address: 500,
  remarks: 2_000,
  taskTitle: 200,
  inquiryImportRows: 1_000,
} as const;
