import { z } from "zod";

import { activityCalendarDate } from "@/app/api/construction/labour/_activity/activity-fields";
import type { FeedSummary } from "@/src/composition/feed-summary";

import { checkInPerson } from "../entry-models";

/** Today beside a feed (ADR CM-0082 §7): only what the viewer may see. */
export const ConstructionReportingFeedSummaryResponseModel = z.object({
  /** Today in the Company's time zone. */
  date: activityCalendarDate,
  timeZone: z.string(),
  /** Null without Team Members Read, and on a Project's Activity. */
  signedIn: z
    .object({
      count: z.number().int().min(0),
      /** The latest eight, once each. */
      people: z.array(
        z.object({
          memberId: z.uuid(),
          name: z.string(),
          at: z.iso.datetime(),
          /** "Chrome on Android"; null when unknown. */
          device: z.string().nullable(),
        }),
      ),
    })
    .nullable(),
  /** Null without Attendance Read. */
  checkedIn: z
    .object({
      count: z.number().int().min(0),
      /** The latest eight, once each, by their first Check In of the day. */
      people: z.array(
        z.object({ person: checkInPerson, at: z.iso.datetime() }),
      ),
    })
    .nullable(),
  /** Entries about records and Projects' teams; not sign-ins or check-ins. */
  changes: z.number().int().min(0),
  comments: z.number().int().min(0),
});

export type ConstructionReportingFeedSummaryResponseModel = z.infer<
  typeof ConstructionReportingFeedSummaryResponseModel
>;

export function toSummaryResponse(
  summary: FeedSummary,
): ConstructionReportingFeedSummaryResponseModel {
  const { signedIn, checkedIn } = summary;
  return {
    ...summary,
    signedIn:
      signedIn == null
        ? null
        : {
            count: signedIn.count,
            people: signedIn.people.map((one) => ({
              ...one,
              at: one.at.toISOString(),
            })),
          },
    checkedIn:
      checkedIn == null
        ? null
        : {
            count: checkedIn.count,
            people: checkedIn.people.map((one) => ({
              ...one,
              at: one.at.toISOString(),
            })),
          },
  };
}
