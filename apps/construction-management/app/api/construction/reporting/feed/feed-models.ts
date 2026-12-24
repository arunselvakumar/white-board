import { z } from "zod";

import {
  activityProject,
  DATES_IN_ORDER,
  datesInOrder,
  personActivityQueryFields,
} from "@/app/api/construction/labour/_activity/activity-fields";
import type { FeedEntry } from "@/src/composition/feed";
import type { ActivityPage } from "@/src/composition/labour-activity";
import { FEED_TYPES } from "@/src/reporting/domain/feed-types";

import {
  checkInFields,
  entryBase,
  entryEmployees,
  recordEntry,
  toEntriesResponse,
} from "./entry-models";

export const ListConstructionReportingFeedRequestModel = z
  .object({
    type: z
      .enum(FEED_TYPES)
      .default("all")
      .describe(
        "people: Employees added, removed and transferred, and changes to people's records; check_ins: each Check In and Check Out (Attendance Read); sign_ins: signing in and out, and passwords (Team Members Read); the rest: recorded changes to that part of the work.",
      ),
    ...personActivityQueryFields,
  })
  .refine(datesInOrder, DATES_IN_ORDER);

const remark = z.string().nullable();

export const ConstructionReportingFeedEntryResponseModel = z.discriminatedUnion(
  "kind",
  [
    z.object({
      ...entryBase,
      kind: z.enum(["employee_added", "employee_removed"]),
      employees: entryEmployees,
      project: activityProject,
      remark,
    }),
    z.object({
      ...entryBase,
      kind: z.literal("employee_transferred"),
      employees: entryEmployees,
      fromProject: activityProject,
      toProject: activityProject,
      remark,
    }),
    z.object({
      ...entryBase,
      kind: z.literal("check_in"),
      /** Null: checked in under no Project (ADR CM-0058); the Owner only. */
      project: activityProject.nullable(),
      ...checkInFields,
    }),
    recordEntry,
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
  return toEntriesResponse(page);
}
