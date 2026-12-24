import { z } from "zod";

import {
  activityCalendarDate,
  activityProject,
  checkInActivityFields,
  DATES_IN_ORDER,
  datesInOrder,
  personActivityQueryFields,
} from "@/app/api/construction/labour/_activity/activity-fields";
import { FEED_TYPES, type FeedEntry } from "@/src/composition/feed";
import type { ActivityPage } from "@/src/composition/labour-activity";
import { RECORD_AREAS } from "@/src/reporting/domain/record-changes";

export const ListConstructionReportingFeedRequestModel = z
  .object({
    type: z
      .enum(FEED_TYPES)
      .default("all")
      .describe(
        "team: Employees added, removed, transferred; check_ins: each Check In and Check Out (Attendance Read); the rest: recorded changes in that area, for the Owner only.",
      ),
    ...personActivityQueryFields,
  })
  .refine(datesInOrder, DATES_IN_ORDER);

const base = {
  /** Unique within the feed. */
  id: z.string(),
  /** The day it applies to: a removal's last day, else the day it was recorded. */
  date: activityCalendarDate,
  recordedAt: z.iso.datetime(),
  /** Who recorded it; a removed Team Member keeps their name. */
  by: z.string().nullable(),
};

/** One command's Employees, by name: one entry for a batch. */
const employees = z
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
const remark = z.string().nullable();

export const ConstructionReportingFeedEntryResponseModel = z.discriminatedUnion(
  "kind",
  [
    z.object({
      ...base,
      kind: z.enum(["employee_added", "employee_removed"]),
      employees,
      project: activityProject,
      remark,
    }),
    z.object({
      ...base,
      kind: z.literal("employee_transferred"),
      employees,
      fromProject: activityProject,
      toProject: activityProject,
      remark,
    }),
    z.object({
      ...base,
      kind: z.literal("check_in"),
      /** Who was checked in or out. */
      person: z.object({
        kind: z.enum(["employee", "vendor"]),
        id: z.uuid(),
        /** Kept after they were deleted. */
        name: z.string(),
        /** An Employee's Role name, or "Vendor". */
        role: z.string().nullable(),
        /** The viewer may open their page and they are not deleted. */
        canOpen: z.boolean(),
      }),
      /** Null: checked in under no Project (ADR CM-0058); the Owner only. */
      project: activityProject.nullable(),
      ...checkInActivityFields,
    }),
    /** A recorded change to any other record (ADR CM-0080 §4); the Owner only. */
    z.object({
      ...base,
      kind: z.literal("record"),
      /** The Type that filters it. */
      area: z.enum(RECORD_AREAS),
      /** Reads as `lead`, then `many` or the record's name, then `tail`. */
      sentence: z.object({
        lead: z.string(),
        /** "3 Tasks", when one command changed several. */
        many: z.string().nullable(),
        tail: z.string(),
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
      /** The one Project they are all on. */
      project: activityProject.nullable(),
      /** The day or month it is about, a reason, a remark's text or a file's name. */
      note: z.string().nullable(),
    }),
  ],
);

export const ListConstructionReportingFeedResponseModel = z.object({
  /** Newest effective date first, then the latest recorded. */
  items: z.array(ConstructionReportingFeedEntryResponseModel),
  /** Send back as `cursor` for the next page; null on the last. */
  nextCursor: z.string().nullable(),
  /** The Company's IANA time zone, for showing recorded times. */
  timeZone: z.string(),
});

export type ListConstructionReportingFeedResponseModel = z.infer<
  typeof ListConstructionReportingFeedResponseModel
>;

export function toFeedResponse(
  page: ActivityPage<FeedEntry>,
): ListConstructionReportingFeedResponseModel {
  return {
    items: page.items.map((entry) =>
      entry.kind === "check_in"
        ? {
            ...entry,
            at: entry.at.toISOString(),
            recordedAt: entry.recordedAt.toISOString(),
          }
        : { ...entry, recordedAt: entry.recordedAt.toISOString() },
    ),
    nextCursor: page.nextCursor,
    timeZone: page.timeZone,
  };
}
