import type { ActivityKey } from "@/src/shared-kernel/activity-key";
import type { AuditChange } from "@/src/shared-kernel/audit-reader";
import type { CalendarDate } from "@/src/shared-kernel/calendar-date";

/**
 * What the reporting context gives the feeds (ADR CM-0080 §3, CM-0082): the
 * audited changes a viewer may see as entries in feed order, what each
 * changed record is called and which Project it is on, and who signed in.
 * The composition says what the viewer may see (`record-scopes.ts`).
 */

/** Changes to these kinds of record, on these Projects, by this User. */
export type RecordChangeScope = {
  /** `RECORD_KINDS`; null for every kind, known or not. */
  recordKinds: readonly string[] | null;
  /** Only records on one of these Projects; null wherever they are. */
  projectIds: readonly string[] | null;
  /** Only what this User did; null for everyone. */
  by: string | null;
};

export type RecordChangeFilter = {
  workspaceId: string;
  /** The Company's: it dates an entry by when it was recorded. */
  timeZone: string;
  /** A change shows when any one of them allows it. */
  scopes: readonly RecordChangeScope[];
  /** Only signing in and passwords, only the rest, or both. */
  access: "only" | "without" | "with";
  from: CalendarDate | null;
  to: CalendarDate | null;
};

export type RecordChangeWindow = RecordChangeFilter & {
  before: ActivityKey | null;
  limit: number;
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
  /** What its comments are kept under (`ChangeBatch`). */
  subjectId: string;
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
  /** The User it is about: a Team Member, an Employee who signs in, a leave. */
  userId: string | null;
};

/** A Team Member who signed in, and when they last did. */
export type SignedInMember = {
  memberId: string;
  name: string;
  at: Date;
  device: string | null;
};

export type RecordChangeSource = {
  changes(window: RecordChangeWindow): Promise<RecordChangeRow[]>;
  /** How many entries `changes` has for the filter. */
  count(filter: RecordChangeFilter): Promise<number>;
  /** Who signed in on these days, the latest first. */
  signedIn(
    filter: Pick<RecordChangeFilter, "workspaceId" | "timeZone"> & {
      from: CalendarDate;
      to: CalendarDate;
    },
  ): Promise<SignedInMember[]>;
  /** Role names by id, deleted Roles' too. */
  roleNames(
    workspaceId: string,
    ids: readonly string[],
  ): Promise<Map<string, string>>;
  /** By `recordKey`, deleted ones too; one whose row is gone is left out. */
  records(
    workspaceId: string,
    refs: readonly RecordRef[],
  ): Promise<Map<string, FeedRecord>>;
};

export function recordKey(ref: RecordRef): string {
  return `${ref.kind}:${ref.id}`;
}
