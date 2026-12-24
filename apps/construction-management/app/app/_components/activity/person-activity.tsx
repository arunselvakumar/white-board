"use client";

import { useSuspenseInfiniteQuery } from "@tanstack/react-query";
import { LogIn, LogOut } from "lucide-react";

import {
  feedPaging,
  type ActivityFeedItem,
} from "@/app/app/_components/activity/activity-feed";
import {
  ProjectName,
  type ActivityProject,
} from "@/app/app/_components/activity/activity-people";
import {
  ActivityPages,
  FilteredActivity,
} from "@/app/app/_components/activity/filtered-activity";
import { checkInActivityParts } from "@/app/app/_components/check-in/check-in-activity";
import { formatTime } from "@/app/app/_components/check-in/check-in-entry-parts";
import {
  PERSON_ACTIVITY_TYPES,
  type PersonActivityEntry,
  type PersonActivityFilter,
  type vendorActivityQuery,
} from "@/src/queries/activity";

/**
 * What an Employee's and a Vendor's Activity tabs share
 * (ADR CM-0038 §5, CM-0044 §7): the Projects added and removed and the
 * check-in entries in words.
 */

/** Shown on a Vendor's empty feed. */
export const PERSON_ACTIVITY_EMPTY =
  "Nothing yet. Projects they are added to, and their check-in entries, will show here.";

/** An Employee's check-in entry, which may be under no Project (ADR CM-0058). */
type EmployeeCheckInEntry = Omit<
  Extract<PersonActivityEntry, { kind: "check_in" }>,
  "project"
> & { project: ActivityProject | null };

/** How a check-in entry's line starts (ADR CM-0044 §2). */
const CHECKED_START: Record<
  Extract<PersonActivityEntry, { kind: "check_in" }>["action"],
  string
> = {
  check_in: "Checked in",
  check_out: "Checked out",
};

/**
 * A Project added or removed, or a check-in entry, in words; times in the
 * Company's time zone. The same on every person's feed.
 */
export function personActivityItem(
  entry: PersonActivityEntry | EmployeeCheckInEntry,
  timeZone: string,
): ActivityFeedItem {
  const base = {
    id: entry.id,
    date: entry.date,
    recordedAt: entry.recordedAt,
    by: entry.by,
  };
  switch (entry.kind) {
    case "project_added":
      return {
        ...base,
        icon: LogIn,
        tone: "added",
        title: (
          <>
            Added to <ProjectName project={entry.project} />
          </>
        ),
        detail: entry.remark ?? undefined,
      };
    case "project_removed":
      return {
        ...base,
        icon: LogOut,
        tone: "removed",
        title: (
          <>
            Removed from <ProjectName project={entry.project} />
          </>
        ),
        detail: entry.remark ?? undefined,
      };
    case "check_in": {
      const time = formatTime(entry.at, timeZone);
      return {
        ...base,
        ...checkInActivityParts(
          entry,
          `${CHECKED_START[entry.action]} ${entry.project == null ? "without a Project" : `at ${entry.project.name}`} · ${time}`,
        ),
        title: (
          <>
            <strong className="font-medium">
              {CHECKED_START[entry.action]}
            </strong>{" "}
            {entry.project == null ? (
              "without a Project"
            ) : (
              <>
                at <ProjectName project={entry.project} />
              </>
            )}{" "}
            · {time}
          </>
        ),
      };
    }
  }
}

const PERSON_TYPE_ITEMS = [
  { value: "all", label: "All" },
  { value: "projects", label: "Projects" },
  { value: "check_ins", label: "Check-In" },
] as const;

/** A Vendor's feed for one filter. */
type PersonActivityQuery = (
  filter: PersonActivityFilter,
) => ReturnType<typeof vendorActivityQuery>;

function PersonActivityList({
  query: activityQuery,
  filter,
  now,
}: {
  query: PersonActivityQuery;
  filter: PersonActivityFilter;
  now?: Date;
}) {
  const query = useSuspenseInfiniteQuery(activityQuery(filter));
  return (
    <ActivityPages
      pages={query.data.pages}
      item={personActivityItem}
      paging={feedPaging(query)}
      emptyMessage={PERSON_ACTIVITY_EMPTY}
      now={now}
    />
  );
}

/**
 * A Vendor's Activity tab (ADR CM-0044 §7): the
 * Projects they were added to and removed from, and their check-in
 * entries, filtered by Type (All, Projects, Check-In), Project and dates.
 */
export function PersonActivity({
  query,
  now,
}: {
  query: PersonActivityQuery;
  /** For stories: what "Today" is. */
  now?: Date;
}) {
  return (
    <FilteredActivity
      types={PERSON_ACTIVITY_TYPES}
      typeItems={PERSON_TYPE_ITEMS}
    >
      {(filter) => (
        <PersonActivityList query={query} filter={filter} now={now} />
      )}
    </FilteredActivity>
  );
}
