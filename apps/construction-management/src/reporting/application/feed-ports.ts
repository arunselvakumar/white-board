import type { ActivityKey } from "@/src/shared-kernel/activity-key";
import type { AuditChange } from "@/src/shared-kernel/audit-reader";
import type { CalendarDate } from "@/src/shared-kernel/calendar-date";

/**
 * What the reporting context gives the Feed (ADR CM-0080 §3): every audited
 * change in the Company as entries in feed order, and what each changed
 * record is called and which Project it is on. For the Owner only; the
 * composition decides that.
 */

export type RecordChangeWindow = {
  workspaceId: string;
  /** The Company's: it dates an entry by when it was recorded. */
  timeZone: string;
  before: ActivityKey | null;
  limit: number;
  /** Only records on this Project. */
  projectId: string | null;
  /** Only these kinds of record (`RECORD_KINDS`); null for every kind. */
  recordKinds: readonly string[] | null;
  from: CalendarDate | null;
  to: CalendarDate | null;
};

/** A record by its kind and id; a file or a remark counts as its document. */
export type RecordRef = { kind: string; id: string };

/**
 * What one command did to one or more records of a kind: a bulk approval or
 * an attendance sheet is one entry.
 */
export type RecordChangeRow = {
  key: ActivityKey;
  kind: "record";
  action: string;
  recordKind: string;
  /** Each record once. */
  records: RecordRef[];
  changes: AuditChange[];
  by: string;
};

export type FeedRecord = {
  /** Null when it has none to show, e.g. a Company's settings. */
  name: string | null;
  /** The one Project it is on, or null. */
  projectId: string | null;
  deleted: boolean;
};

export type RecordChangeSource = {
  changes(window: RecordChangeWindow): Promise<RecordChangeRow[]>;
  /** By `recordKey`, deleted ones too; one whose row is gone is left out. */
  records(
    workspaceId: string,
    refs: readonly RecordRef[],
  ): Promise<Map<string, FeedRecord>>;
};

export function recordKey(ref: RecordRef): string {
  return `${ref.kind}:${ref.id}`;
}
