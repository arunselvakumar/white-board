"use client";

import { useQuery, useSuspenseInfiniteQuery } from "@tanstack/react-query";
import { useQueryStates } from "nuqs";

import { feedPaging } from "@/app/app/_components/activity/activity-feed";
import {
  FEED_SEARCH,
  feedFilter,
} from "@/app/app/_components/activity/activity-search-params";
import {
  FeedFilters,
  FeedTypes,
  PROJECT_ICON,
} from "@/app/app/_components/feed/feed-filters";
import { FeedList } from "@/app/app/_components/feed/feed-list";
import { FeedScreen } from "@/app/app/_components/feed/feed-screen";
import { TYPE_LABELS } from "@/app/app/_components/feed/feed-words";
import { feedQuery, type FeedFilter } from "@/src/queries/activity";
import { projectOptionsQuery } from "@/src/queries/projects";
import type { FeedType } from "@/src/reporting/domain/feed-types";

const EMPTY = "Nothing yet. What your team adds and changes will show here.";
const EMPTY_FILTERED = "Nothing matches these filters.";
const ALL_PROJECTS = "all";

function FeedEntries({ filter }: { filter: FeedFilter }) {
  const query = useSuspenseInfiniteQuery(feedQuery(filter));
  const filtered =
    filter.type !== "all" ||
    filter.projectId != null ||
    filter.from != null ||
    filter.to != null;
  return (
    <FeedList
      pages={query.data.pages}
      paging={feedPaging(query)}
      inProject={false}
      empty={filtered ? EMPTY_FILTERED : EMPTY}
    />
  );
}

function useProjectItems(chosen: string | null) {
  const projects = useQuery(projectOptionsQuery);
  const items = [
    { value: ALL_PROJECTS, label: "All Projects" },
    ...(projects.data?.items ?? []).map((project) => ({
      value: project.id,
      label: project.name,
    })),
  ];
  if (chosen != null && !items.some((item) => item.value === chosen))
    items.push({ value: chosen, label: "This Project" });
  return items;
}

/**
 * The Feed (ADR CM-0080, CM-0082): what is happening across the Company, as
 * far as the viewer may see, filtered by Type, Project and dates kept in the
 * address.
 */
export function FeedPage({
  types,
  timeZone,
}: {
  /** The Types that can show this viewer anything. */
  types: readonly FeedType[];
  timeZone: string;
}) {
  const [search, setSearch] = useQueryStates(FEED_SEARCH);
  const filter = feedFilter(search);
  const projects = useProjectItems(filter.projectId);
  return (
    <FeedScreen
      title="Feed"
      meta="What is happening across your Company"
      projectId={null}
      filterKey={JSON.stringify(filter)}
      filters={
        <FeedFilters
          icon={PROJECT_ICON}
          timeZone={timeZone}
          range={{ from: search.from, to: search.to }}
          onRange={(range) => {
            void setSearch(range);
          }}
          choice={{
            label: "Project",
            value: filter.projectId ?? ALL_PROJECTS,
            all: ALL_PROJECTS,
            items: projects,
            onChange: (projectId) => {
              void setSearch({
                projectId: projectId === ALL_PROJECTS ? null : projectId,
              });
            },
          }}
        />
      }
      types={
        <FeedTypes
          types={types.map((value) => ({ value, label: TYPE_LABELS[value] }))}
          value={filter.type}
          onChange={(type) => {
            void setSearch({ type: type === "all" ? null : type });
          }}
        />
      }
    >
      <FeedEntries filter={filter} />
    </FeedScreen>
  );
}
