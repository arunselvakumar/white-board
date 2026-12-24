import {
  activityPartId,
  type ActivityKey,
} from "@/src/shared-kernel/activity-key";
import type { AuditChange } from "@/src/shared-kernel/audit-reader";
import { todayIn } from "@/src/shared-kernel/calendar-date";

import { recordKindOfDocument } from "./record-changes";

/** Below a Project move or a check-in entry recorded at the same instant. */
const RECORD_RANK = 1;

export type ChangeBatch = {
  key: ActivityKey;
  /**
   * What its comments are kept under: the same whichever of its records the
   * viewer sees, which `key.id` is not.
   */
  subjectId: string;
  action: string;
  recordKind: string;
  records: { kind: string; id: string }[];
  changes: AuditChange[];
  by: string;
};

/**
 * Changes one command made, as one entry each (ADR CM-0080 §3): the same
 * instant, member, action and kind of record. `changes` come newest first,
 * so the first one's id, the greatest, stands for the batch.
 */
export function batchChanges(
  changes: readonly AuditChange[],
  timeZone: string,
): ChangeBatch[] {
  const batches = new Map<string, ChangeBatch>();
  for (const change of changes) {
    const recordKind = recordKindOfDocument(
      change.documentType ?? change.entityType,
    );
    const record = {
      kind: recordKind,
      id: change.documentId ?? change.entityId,
    };
    const together = [
      change.occurredAt.getTime(),
      change.actorUserId,
      change.action,
      recordKind,
    ].join("|");
    const batch = batches.get(together);
    if (batch == null)
      batches.set(together, {
        key: {
          date: todayIn(timeZone, change.occurredAt),
          recordedAt: change.occurredAt,
          rank: RECORD_RANK,
          id: change.id,
        },
        subjectId: activityPartId(together, "comments"),
        action: change.action,
        recordKind,
        records: [record],
        changes: [change],
        by: change.actorUserId,
      });
    else {
      batch.changes.push(change);
      if (!batch.records.some((known) => known.id === record.id))
        batch.records.push(record);
    }
  }
  return [...batches.values()];
}

const PERIOD_DAY = new Intl.DateTimeFormat("en-IN", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
  year: "numeric",
});
const PERIOD_MONTH = new Intl.DateTimeFormat("en-IN", {
  timeZone: "UTC",
  month: "short",
  year: "numeric",
});

function periodLabel(period: string | null | undefined): string | null {
  if (period == null) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(period))
    return PERIOD_DAY.format(new Date(`${period}T00:00:00Z`));
  if (/^\d{4}-\d{2}$/.test(period))
    return PERIOD_MONTH.format(new Date(`${period}-01T00:00:00Z`));
  return null;
}

/** The value every change of a batch shares, or null. */
function shared(values: readonly (string | null)[]): string | null {
  const [first] = values;
  return first != null && values.every((value) => value === first)
    ? first
    : null;
}

/** The day or month a batch is about, and why, when all of it agrees. */
export function batchNote(changes: readonly AuditChange[]): string | null {
  const parts = [
    periodLabel(shared(changes.map((change) => change.period))),
    shared(changes.map((change) => change.note)),
  ].filter((part) => part != null && part !== "");
  return parts.length === 0 ? null : parts.join(" · ");
}
