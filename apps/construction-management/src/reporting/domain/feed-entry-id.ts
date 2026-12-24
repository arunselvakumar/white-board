import {
  isCalendarDate,
  type CalendarDate,
} from "@/src/shared-kernel/calendar-date";
import { DomainError } from "@/src/shared-kernel/domain-error";
import { isUuid } from "@/src/shared-kernel/ids";

/**
 * What an entry is about, for its comments: Employees moving between
 * Projects, one check-in entry, or what one command recorded.
 */
export const FEED_SUBJECT_KINDS = ["move", "check_in", "record"] as const;
export type FeedSubjectKind = (typeof FEED_SUBJECT_KINDS)[number];

/** One thing that happened, the same in the Feed and in a Project's Activity. */
export type FeedSubject = { kind: FeedSubjectKind; id: string };

/** A subject and where the Feed has it, which is all it takes to read it. */
export type FeedEntryRef = FeedSubject & {
  date: CalendarDate;
  recordedAt: Date;
};

export function subjectKey(subject: FeedSubject): string {
  return `${subject.kind}:${subject.id}`;
}

/** An entry's id: the same whoever reads it, on whichever feed. */
export function encodeEntryId(ref: FeedEntryRef): string {
  return Buffer.from(
    JSON.stringify([ref.kind, ref.date, ref.recordedAt.getTime(), ref.id]),
    "utf8",
  ).toString("base64url");
}

/** The last time a `Date` can hold. */
const MAX_TIME = 8_640_000_000_000_000;

function isSubjectKind(value: unknown): value is FeedSubjectKind {
  return (FEED_SUBJECT_KINDS as readonly unknown[]).includes(value);
}

export function decodeEntryId(raw: string): FeedEntryRef {
  const invalid = () =>
    new DomainError("INVALID_ENTRY", "The activity's id is not valid.");
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(raw, "base64url").toString("utf8"));
  } catch {
    throw invalid();
  }
  if (!Array.isArray(parsed) || parsed.length !== 4) throw invalid();
  const [kind, date, time, id] = parsed as unknown[];
  if (
    !isSubjectKind(kind) ||
    typeof date !== "string" ||
    !isCalendarDate(date) ||
    typeof time !== "number" ||
    !Number.isInteger(time) ||
    Math.abs(time) > MAX_TIME ||
    typeof id !== "string" ||
    !isUuid(id)
  )
    throw invalid();
  return { kind, date, recordedAt: new Date(time), id };
}
