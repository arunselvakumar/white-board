"use client";

import { useQuery } from "@tanstack/react-query";
import { parseAsStringLiteral, useQueryStates } from "nuqs";
import { useMemo, type ReactNode } from "react";

import {
  ActivityFeed,
  ActivityFeedBoundary,
  type feedPaging,
  type ActivityFeedItem,
} from "@/app/app/_components/activity/activity-feed";
import {
  ActivityDateRange,
  ActivityFilterSelect,
} from "@/app/app/_components/activity/activity-filters";
import {
  orderedRange,
  parseAsCalendarDate,
  parseAsUuid,
} from "@/app/app/_components/activity/activity-search-params";
import { projectOptionsQuery } from "@/src/queries/projects";

/** The pages read so far, worded by `item`, with Load more. */
export function ActivityPages<Entry>({
  pages,
  item,
  paging,
  emptyMessage,
  now,
}: {
  pages: readonly { items: readonly Entry[]; timeZone: string }[];
  item: (entry: Entry, timeZone: string) => ActivityFeedItem;
  paging: ReturnType<typeof feedPaging>;
  emptyMessage: string;
  now?: Date;
}) {
  const timeZone = pages[0]?.timeZone ?? "Asia/Kolkata";
  return (
    <ActivityFeed
      items={pages.flatMap((page) =>
        page.items.map((entry) => item(entry, timeZone)),
      )}
      timeZone={timeZone}
      emptyMessage={emptyMessage}
      now={now}
      {...paging}
    />
  );
}

const ALL_PROJECTS = "all";

/** A feed's filters as the address holds them. */
export type ActivityFilter<Type extends string> = {
  type: Type | "all";
  projectId: string | null;
  from: string | null;
  to: string | null;
};

/**
 * A feed across Projects, such as a person's Activity tab or the Feed:
 * Type, Project and a date range kept in the address, then `children` (the
 * feed for that filter) inside the feed's loading and error states. A new
 * filter starts with a fresh error state.
 */
export function FilteredActivity<Type extends string>({
  types,
  typeItems,
  children,
}: {
  /** The Type filter's values; "all" is the default. */
  types: readonly (Type | "all")[];
  typeItems: readonly { value: Type | "all"; label: string }[];
  children: (filter: ActivityFilter<Type>) => ReactNode;
}) {
  // Typed as text: nuqs cannot carry a generic literal through its default.
  const parsers = useMemo(
    () => ({
      type: parseAsStringLiteral<string>(types).withDefault("all"),
      projectId: parseAsUuid,
      from: parseAsCalendarDate,
      to: parseAsCalendarDate,
    }),
    [types],
  );
  const [filters, setFilters] = useQueryStates(parsers);
  const type = filters.type as Type | "all";
  const projects = useQuery(projectOptionsQuery);
  const projectItems = [
    { value: ALL_PROJECTS, label: "All Projects" },
    ...(projects.data?.items ?? []).map((project) => ({
      value: project.id,
      label: project.name,
    })),
  ];
  if (
    filters.projectId != null &&
    !projectItems.some((item) => item.value === filters.projectId)
  )
    projectItems.push({ value: filters.projectId, label: "This Project" });
  const filter: ActivityFilter<Type> = {
    type,
    projectId: filters.projectId,
    ...orderedRange(filters.from, filters.to),
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <ActivityFilterSelect
          label="Type"
          value={type}
          items={typeItems}
          onChange={(type) => {
            void setFilters({ type: type === "all" ? null : type });
          }}
        />
        <ActivityFilterSelect
          label="Project"
          value={filters.projectId ?? ALL_PROJECTS}
          items={projectItems}
          onChange={(projectId) => {
            void setFilters({
              projectId: projectId === ALL_PROJECTS ? null : projectId,
            });
          }}
        />
        <ActivityDateRange
          from={filters.from}
          to={filters.to}
          onChange={(next) => {
            void setFilters(next);
          }}
        />
      </div>
      <ActivityFeedBoundary key={JSON.stringify(filter)}>
        {children(filter)}
      </ActivityFeedBoundary>
    </div>
  );
}
