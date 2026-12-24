"use client";

import { useSuspenseInfiniteQuery } from "@tanstack/react-query";
import {
  ArrowRightLeft,
  Building2,
  Handshake,
  HardHat,
  IndianRupee,
  Library,
  ListChecks,
  Megaphone,
  Package,
  Settings,
  UserMinus,
  UserPlus,
  Users,
  type LucideIcon,
} from "lucide-react";

import {
  feedPaging,
  type ActivityFeedItem,
} from "@/app/app/_components/activity/activity-feed";
import {
  CheckInPersonName,
  employeesDetail,
  EmployeesName,
  Named,
  ProjectName,
  showNames,
} from "@/app/app/_components/activity/activity-people";
import {
  ActivityPages,
  FilteredActivity,
} from "@/app/app/_components/activity/filtered-activity";
import { PageHeader } from "@/app/app/_components/app-shell/page-header";
import {
  CHECKED,
  checkInActivityParts,
} from "@/app/app/_components/check-in/check-in-activity";
import { formatTime } from "@/app/app/_components/check-in/check-in-entry-parts";
import {
  feedQuery,
  MEMBER_FEED_TYPES,
  OWNER_FEED_TYPES,
  type FeedEntry,
  type FeedFilter,
  type FeedType,
} from "@/src/queries/activity";

import { feedRecordHref } from "./feed-record-links";

type RecordEntry = Extract<FeedEntry, { kind: "record" }>;

const TYPE_LABELS: Record<FeedType, string> = {
  all: "All",
  team: "Team changes",
  check_ins: "Check-In",
  projects: "Projects",
  site_work: "Site work",
  tracking: "Tasks, issues and inspections",
  materials: "Materials",
  payments: "Payments",
  sales: "Inquiries",
  people: "Human Resources",
  marketing: "Marketing",
  masters: "Masters",
  company: "Company settings",
};

const AREA_ICONS: Record<RecordEntry["area"], LucideIcon> = {
  projects: Building2,
  site_work: HardHat,
  tracking: ListChecks,
  materials: Package,
  payments: IndianRupee,
  sales: Handshake,
  people: Users,
  marketing: Megaphone,
  masters: Library,
  company: Settings,
};

const EMPTY: Record<"owner" | "member", string> = {
  owner:
    "Nothing yet. What your team adds, changes and approves will show here.",
  member:
    "Nothing yet. Employees added to your Projects, and who checked in and out, will show here.",
};

const EMPTY_FILTERED = "Nothing matches these filters.";

function typeItems(types: readonly FeedType[]) {
  return types.map((value) => ({ value, label: TYPE_LABELS[value] }));
}

/** "Purchase Order PO-12 approved · Tower A". */
function recordTitle(entry: RecordEntry) {
  const { sentence, records, project } = entry;
  const [only] = records;
  return (
    <>
      {sentence.lead}{" "}
      {sentence.many != null ? (
        <strong className="font-medium">{sentence.many}</strong>
      ) : only == null ? null : (
        <Named href={feedRecordHref(only)}>{only.name}</Named>
      )}{" "}
      {sentence.tail}
      {project == null ? null : (
        <>
          {" "}
          · <ProjectName project={project} />
        </>
      )}
    </>
  );
}

function recordNames(entry: RecordEntry): ActivityFeedItem["more"] {
  if (entry.sentence.many == null || entry.records.length === 0)
    return undefined;
  const names = entry.records.map((record) => ({
    key: record.id,
    name: <Named href={feedRecordHref(record)}>{record.name}</Named>,
  }));
  return showNames(
    entry.moreRecords === 0
      ? names
      : [...names, { key: "more", name: <>and {entry.moreRecords} more</> }],
  );
}

/** One Feed entry in words; times in the Company's time zone. */
export function feedItem(entry: FeedEntry, timeZone: string): ActivityFeedItem {
  const base = {
    id: entry.id,
    date: entry.date,
    recordedAt: entry.recordedAt,
    by: entry.by,
  };
  switch (entry.kind) {
    case "employee_added":
      return {
        ...base,
        icon: UserPlus,
        tone: "added",
        title: (
          <>
            <EmployeesName employees={entry.employees} /> added to{" "}
            <ProjectName project={entry.project} />
          </>
        ),
        ...employeesDetail(entry.employees, entry.remark),
      };
    case "employee_removed":
      return {
        ...base,
        icon: UserMinus,
        tone: "removed",
        title: (
          <>
            <EmployeesName employees={entry.employees} /> removed from{" "}
            <ProjectName project={entry.project} />
          </>
        ),
        ...employeesDetail(entry.employees, entry.remark),
      };
    case "employee_transferred":
      return {
        ...base,
        icon: ArrowRightLeft,
        title: (
          <>
            <EmployeesName employees={entry.employees} /> transferred from{" "}
            <ProjectName project={entry.fromProject} /> to{" "}
            <ProjectName project={entry.toProject} />
          </>
        ),
        ...employeesDetail(entry.employees, entry.remark),
      };
    case "check_in": {
      const { person, project } = entry;
      const time = formatTime(entry.at, timeZone);
      const place =
        project == null ? "without a Project" : `at ${project.name}`;
      return {
        ...base,
        ...checkInActivityParts(
          entry,
          `${person.name} ${CHECKED[entry.action]} ${place} · ${time}`,
        ),
        title: (
          <>
            <CheckInPersonName person={person} /> {CHECKED[entry.action]}{" "}
            {project == null ? (
              "without a Project"
            ) : (
              <>
                at <ProjectName project={project} />
              </>
            )}{" "}
            · {time}
            {person.role == null ? null : (
              <span className="text-muted-foreground"> · {person.role}</span>
            )}
          </>
        ),
      };
    }
    case "record":
      return {
        ...base,
        icon: AREA_ICONS[entry.area],
        title: recordTitle(entry),
        detail: entry.note ?? undefined,
        more: recordNames(entry),
      };
  }
}

function FeedList({
  filter,
  owner,
  now,
}: {
  filter: FeedFilter;
  owner: boolean;
  now?: Date;
}) {
  const query = useSuspenseInfiniteQuery(feedQuery(filter));
  const filtered =
    filter.type !== "all" ||
    filter.projectId != null ||
    filter.from != null ||
    filter.to != null;
  return (
    <ActivityPages
      pages={query.data.pages}
      item={feedItem}
      paging={feedPaging(query)}
      emptyMessage={
        filtered ? EMPTY_FILTERED : EMPTY[owner ? "owner" : "member"]
      }
      now={now}
    />
  );
}

/**
 * The Feed (ADR CM-0080): what happened on every Project the viewer is on,
 * and for the Owner every change in the Company, filtered by Type, Project
 * and dates kept in the address.
 */
export function FeedPage({
  owner,
  now,
}: {
  owner: boolean;
  /** For stories: what "Today" is. */
  now?: Date;
}) {
  const types: readonly FeedType[] = owner
    ? OWNER_FEED_TYPES
    : MEMBER_FEED_TYPES;
  return (
    <div className="w-full max-w-4xl space-y-6 p-6">
      <PageHeader
        title="Feed"
        meta={
          owner
            ? "Everything that happened across your Projects and your Company."
            : "What happened across your Projects."
        }
      />
      <FilteredActivity types={types} typeItems={typeItems(types)}>
        {(filter) => <FeedList filter={filter} owner={owner} now={now} />}
      </FilteredActivity>
    </div>
  );
}
