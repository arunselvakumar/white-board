"use client";

import { useQuery, useSuspenseInfiniteQuery } from "@tanstack/react-query";
import { useQueryStates } from "nuqs";

import { feedPaging } from "@/app/app/_components/activity/activity-feed";
import {
  PROJECT_ACTIVITY_SEARCH,
  projectActivityFilter,
} from "@/app/app/_components/activity/activity-search-params";
import {
  FeedFilters,
  FeedTypes,
  WHO_ICON,
} from "@/app/app/_components/feed/feed-filters";
import { FeedList } from "@/app/app/_components/feed/feed-list";
import { FeedScreen } from "@/app/app/_components/feed/feed-screen";
import { TYPE_LABELS } from "@/app/app/_components/feed/feed-words";
import {
  projectActivityQuery,
  type ProjectActivityFilter,
  type ProjectActivityWho,
} from "@/src/queries/activity";
import { projectQuery } from "@/src/queries/projects";
import type { ProjectActivityType } from "@/src/reporting/domain/feed-types";

const EMPTY =
  "Nothing yet. What your team adds and changes on this Project will show here.";
const EMPTY_FILTERED = "Nothing matches these filters.";

const WHO_ITEMS: { value: ProjectActivityWho; label: string }[] = [
  { value: "all", label: "Everyone" },
  { value: "employees", label: "Employees" },
  { value: "vendors", label: "Vendors" },
];

function ProjectActivityEntries({
  projectId,
  filter,
}: {
  projectId: string;
  filter: ProjectActivityFilter;
}) {
  const query = useSuspenseInfiniteQuery(
    projectActivityQuery(projectId, filter),
  );
  const filtered =
    filter.type !== "all" ||
    filter.who !== "all" ||
    filter.from != null ||
    filter.to != null;
  return (
    <FeedList
      pages={query.data.pages}
      paging={feedPaging(query)}
      inProject
      empty={filtered ? EMPTY_FILTERED : EMPTY}
    />
  );
}

/**
 * A Project's Activity (ADR CM-0038 §4, CM-0082 §2): what the Feed has about
 * this Project, filtered by Type, Who and dates kept in the address.
 */
export function ProjectActivityPage({
  projectId,
  types,
  timeZone,
}: {
  projectId: string;
  /** The Types that can show this viewer anything. */
  types: readonly ProjectActivityType[];
  timeZone: string;
}) {
  const [search, setSearch] = useQueryStates(PROJECT_ACTIVITY_SEARCH);
  const filter = projectActivityFilter(search);
  const project = useQuery(projectQuery(projectId));
  return (
    <FeedScreen
      title="Activity"
      meta={`What is happening on ${project.data?.name ?? "this Project"}`}
      projectId={projectId}
      filterKey={JSON.stringify(filter)}
      filters={
        <FeedFilters
          icon={WHO_ICON}
          timeZone={timeZone}
          range={{ from: search.from, to: search.to }}
          onRange={(range) => {
            void setSearch(range);
          }}
          choice={{
            label: "Who",
            value: filter.who,
            all: "all",
            items: WHO_ITEMS,
            onChange: (who) => {
              void setSearch({ who: who === "all" ? null : who });
            },
          }}
        />
      }
      types={
        <FeedTypes
          types={types.map((value) => ({
            value,
            label: value === "people" ? "Team" : TYPE_LABELS[value],
          }))}
          value={filter.type}
          onChange={(type) => {
            void setSearch({ type: type === "all" ? null : type });
          }}
        />
      }
    >
      <ProjectActivityEntries projectId={projectId} filter={filter} />
    </FeedScreen>
  );
}
