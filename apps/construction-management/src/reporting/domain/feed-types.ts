import type { RecordGroup } from "./record-changes";

/** The Feed's Types, in the order it shows them (ADR CM-0082 §5). */
export const FEED_TYPES = [
  "all",
  "site_work",
  "materials",
  "payments",
  "people",
  "check_ins",
  "sign_ins",
  "sales",
  "settings",
] as const satisfies readonly (RecordGroup | "all" | "check_ins")[];
export type FeedType = (typeof FEED_TYPES)[number];

/** Those a Project's own Activity has; `people` is its team. */
export const PROJECT_ACTIVITY_TYPES = [
  "all",
  "site_work",
  "materials",
  "payments",
  "people",
  "check_ins",
  "sales",
] as const satisfies readonly FeedType[];
export type ProjectActivityType = (typeof PROJECT_ACTIVITY_TYPES)[number];
