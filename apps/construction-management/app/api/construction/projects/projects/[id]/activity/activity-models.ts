import { z } from "zod";

import {
  activityCalendarDate,
  activityProject,
  DATES_IN_ORDER,
  datesInOrder,
} from "@/app/api/construction/labour/_activity/activity-fields";
import {
  checkInFields,
  entryBase,
  entryEmployees,
  recordEntry,
  toEntriesResponse,
} from "@/app/api/construction/reporting/feed/entry-models";
import type { ActivityPage } from "@/src/composition/labour-activity";
import {
  PROJECT_ACTIVITY_WHO,
  type ProjectActivityEntry,
} from "@/src/composition/project-activity";
import { PROJECT_ACTIVITY_TYPES } from "@/src/reporting/domain/feed-types";

export const ListConstructionProjectsProjectActivityRequestModel = z
  .object({
    type: z
      .enum(PROJECT_ACTIVITY_TYPES)
      .default("all")
      .describe(
        "people: Employees added, removed and transferred, and their attendance; check_ins: each Check In and Check Out (Attendance Read on the Project); the rest: recorded changes to that part of the work.",
      ),
    who: z
      .enum(PROJECT_ACTIVITY_WHO)
      .default("all")
      .describe(
        "Whose entries: team changes and check-in entries; Vendors have check-in entries only. Recorded changes show under all.",
      ),
    /** Effective dates, inclusive. */
    from: activityCalendarDate.optional(),
    to: activityCalendarDate.optional(),
    /** `nextCursor` of the page before. */
    cursor: z.string().min(1).max(200).optional(),
  })
  .refine(datesInOrder, DATES_IN_ORDER);

const remark = z.string().nullable();

export const ConstructionProjectsProjectActivityEntryResponseModel =
  z.discriminatedUnion("kind", [
    z.object({
      ...entryBase,
      kind: z.enum(["employee_added", "employee_removed"]),
      employees: entryEmployees,
      remark,
    }),
    z.object({
      ...entryBase,
      kind: z.literal("transferred_in"),
      employees: entryEmployees,
      /** Where they came from. */
      fromProject: activityProject.nullable(),
      remark,
    }),
    z.object({
      ...entryBase,
      kind: z.literal("transferred_out"),
      employees: entryEmployees,
      /** Where they went. */
      toProject: activityProject.nullable(),
      remark,
    }),
    z.object({
      ...entryBase,
      kind: z.literal("check_in"),
      ...checkInFields,
    }),
    recordEntry,
  ]);

export const ListConstructionProjectsProjectActivityResponseModel = z.object({
  /** Newest effective date first, then the latest recorded. */
  items: z.array(ConstructionProjectsProjectActivityEntryResponseModel),
  /** Send back as `cursor` for the next page; null on the last. */
  nextCursor: z.string().nullable(),
  /** The Company's IANA time zone, for showing recorded times. */
  timeZone: z.string(),
});

export type ListConstructionProjectsProjectActivityResponseModel = z.infer<
  typeof ListConstructionProjectsProjectActivityResponseModel
>;

export function toProjectActivityResponse(
  page: ActivityPage<ProjectActivityEntry>,
): ListConstructionProjectsProjectActivityResponseModel {
  return toEntriesResponse(page);
}
