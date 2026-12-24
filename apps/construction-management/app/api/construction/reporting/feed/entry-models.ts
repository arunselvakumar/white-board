import { z } from "zod";

import {
  activityCalendarDate,
  activityProject,
  checkInActivityFields,
} from "@/app/api/construction/labour/_activity/activity-fields";
import type { EntryComment } from "@/src/composition/activity-entries";
import type { ActivityPage } from "@/src/composition/labour-activity";
import { RECORD_AREAS } from "@/src/reporting/domain/record-changes";

// What an entry looks like on the Feed and on a Project's Activity alike
// (ADR CM-0082); each feed adds the kinds only it has.

export const ConstructionReportingFeedCommentResponseModel = z.object({
  id: z.uuid(),
  body: z.string(),
  /** Who wrote it; a removed Team Member keeps their name. */
  by: z.string().nullable(),
  createdAt: z.iso.datetime(),
  /** The viewer wrote it, or is the Owner. */
  canDelete: z.boolean(),
});

export type ConstructionReportingFeedCommentResponseModel = z.infer<
  typeof ConstructionReportingFeedCommentResponseModel
>;

/** An entry's id, as the feeds give it. */
export const feedEntryId = z
  .string()
  .min(1)
  .max(300)
  .describe("An entry's `id` from the Feed or a Project's Activity.");

export const entryBase = {
  /** The same in both feeds; send it to read or write its comments. */
  id: z.string(),
  /** The day it applies to: a removal's last day, else the day it was recorded. */
  date: activityCalendarDate,
  recordedAt: z.iso.datetime(),
  /** Who did it; null when unknown, e.g. a wrong password. */
  by: z.string().nullable(),
  /** Their User id, which tells two people of one name apart; null with `by`. */
  byId: z.string().nullable(),
  comments: z.object({
    count: z.number().int().min(0),
    /** The newest three, oldest first. */
    latest: z.array(ConstructionReportingFeedCommentResponseModel),
  }),
};

/** One command's Employees, by name: one entry for a batch. */
export const entryEmployees = z
  .array(
    z.object({
      id: z.uuid(),
      /** Kept after the Employee was deleted. */
      name: z.string(),
      /** "Employee Id". */
      employeeCode: z.string().nullable(),
      /** The Employee's Role name (ADR CM-0055); null once the Role was deleted. */
      role: z.string().nullable(),
      /** The viewer may open the Employee's page and the Employee is not deleted. */
      canOpen: z.boolean(),
    }),
  )
  .min(1);

/** Who was checked in or out. */
export const checkInPerson = z.object({
  kind: z.enum(["employee", "vendor"]),
  id: z.uuid(),
  /** Kept after they were deleted. */
  name: z.string(),
  /** An Employee's Role name, or "Vendor". */
  role: z.string().nullable(),
  /** The viewer may open their page and they are not deleted. */
  canOpen: z.boolean(),
  /** Their sign-in's User id: equal to `byId` when they checked themselves in. */
  userId: z.string().nullable(),
});

export const checkInFields = {
  person: checkInPerson,
  ...checkInActivityFields,
};

/** A recorded change to any other record (ADR CM-0080 §4, CM-0082). */
export const recordEntry = z.object({
  ...entryBase,
  kind: z.literal("record"),
  /** What was done, as the audit trail calls it, e.g. "purchase_order.approved". */
  action: z.string(),
  /** What it is about; `access` is signing in and passwords. */
  area: z.enum(RECORD_AREAS),
  /** After who did it: `lead`, then `many` or the record's name, then `tail`. */
  sentence: z.object({
    lead: z.string(),
    /** "3 Tasks", when one command changed several. */
    many: z.string().nullable(),
    tail: z.string(),
    /** The record's name belongs in the sentence. */
    named: z.boolean(),
  }),
  /** What changed, by name, 100 at most; empty when it has no name. */
  records: z.array(
    z.object({
      /** The kind of record, e.g. "purchase_order". */
      kind: z.string(),
      id: z.string(),
      /** Kept after it was deleted. */
      name: z.string(),
      /** The Project whose pages show it; null for none or a deleted one. */
      projectId: z.uuid().nullable(),
      /** It still exists. */
      canOpen: z.boolean(),
    }),
  ),
  /** Names beyond those in `records`. */
  moreRecords: z.number().int().min(0),
  /** The one person or record it is about, to show repeats as one. */
  about: z.string().nullable(),
  /** The one Project they are all on. */
  project: activityProject.nullable(),
  /** The day or month it is about, a reason, a remark's text, a file's name or a device. */
  note: z.string().nullable(),
  /** What changed in the one record; never an amount, bank detail or ID number. */
  changed: z.array(
    z.object({
      key: z.string(),
      label: z.string(),
      from: z.string().nullable(),
      to: z.string().nullable(),
      /** False: only that it changed, e.g. a mobile number. */
      shown: z.boolean(),
    }),
  ),
});

export function toCommentResponse(
  comment: EntryComment,
): ConstructionReportingFeedCommentResponseModel {
  return { ...comment, createdAt: comment.createdAt.toISOString() };
}

type Json<Entry> = Entry extends unknown
  ? {
      [Key in keyof Entry]: Key extends "comments"
        ? {
            count: number;
            latest: ConstructionReportingFeedCommentResponseModel[];
          }
        : Entry[Key] extends Date
          ? string
          : Entry[Key];
    }
  : never;

/** One page of either feed. */
export function toEntriesResponse<
  Entry extends {
    recordedAt: Date;
    comments: { count: number; latest: EntryComment[] };
  },
>(
  page: ActivityPage<Entry>,
): { items: Json<Entry>[]; nextCursor: string | null; timeZone: string } {
  return {
    items: page.items.map((entry) => {
      const { count, latest } = entry.comments;
      return {
        ...entry,
        ...("at" in entry && entry.at instanceof Date
          ? { at: entry.at.toISOString() }
          : {}),
        recordedAt: entry.recordedAt.toISOString(),
        comments: { count, latest: latest.map(toCommentResponse) },
      } as unknown as Json<Entry>;
    }),
    nextCursor: page.nextCursor,
    timeZone: page.timeZone,
  };
}
