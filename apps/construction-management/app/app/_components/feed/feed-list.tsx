"use client";

import { ClockCounterClockwiseIcon } from "@phosphor-icons/react/ssr";
import { Button } from "@repo/ui/components/button";
import { EmptyState } from "@repo/ui/components/empty-state";

import type { feedPaging } from "@/app/app/_components/activity/activity-feed";
import { FormAlert } from "@/components/auth/form-alert";

import { FeedGroup } from "./feed-group";
import { dayHeading } from "./feed-time";
import { foldActivity, type ActivityEntry } from "./fold-activity";

function byDay(
  entries: readonly ActivityEntry[],
): { date: string; entries: ActivityEntry[] }[] {
  const days: { date: string; entries: ActivityEntry[] }[] = [];
  for (const entry of entries) {
    const last = days.at(-1);
    if (last?.date === entry.date) last.entries.push(entry);
    else days.push({ date: entry.date, entries: [entry] });
  }
  return days;
}

/**
 * The Feed's or a Project's Activity's entries (ADR CM-0082 §5), newest
 * first under the day they apply to, with repeats folded and Load more.
 */
export function FeedList({
  pages,
  paging,
  inProject,
  empty,
  now,
}: {
  pages: readonly { items: readonly ActivityEntry[]; timeZone: string }[];
  paging: ReturnType<typeof feedPaging>;
  inProject: boolean;
  empty: string;
  /** For tests: what "Today" is. */
  now?: Date;
}) {
  const timeZone = pages[0]?.timeZone ?? "Asia/Kolkata";
  const days = byDay(pages.flatMap((page) => page.items));
  if (days.length === 0)
    return (
      <EmptyState
        icon={ClockCounterClockwiseIcon}
        tone="teal"
        title="No activity"
        description={empty}
        className="border"
      />
    );
  return (
    <div className="space-y-7">
      {days.map((day) => {
        const heading = dayHeading(day.date, timeZone, now);
        return (
          <section
            key={day.date}
            aria-label={heading.name}
            className="space-y-3"
          >
            <h2 className="flex flex-wrap items-baseline gap-x-2 text-[15px] font-semibold">
              {heading.name}
              {heading.date == null ? null : (
                <span className="text-muted-foreground text-sm font-normal">
                  {heading.date}
                </span>
              )}
            </h2>
            <ol className="space-y-3">
              {foldActivity(day.entries).map((group) => (
                <FeedGroup
                  // The oldest entry stays when a newer one joins the group.
                  key={group.entries.at(-1)?.id}
                  group={group}
                  timeZone={timeZone}
                  inProject={inProject}
                />
              ))}
            </ol>
          </section>
        );
      })}
      {paging.loadMoreFailed ? (
        <FormAlert message="Couldn't load more. Please try again." />
      ) : null}
      {paging.hasNextPage ? (
        <Button
          type="button"
          variant="outline"
          className="w-full"
          disabled={paging.isFetchingNextPage}
          onClick={paging.onLoadMore}
        >
          {paging.isFetchingNextPage ? "Loading…" : "Load more"}
        </Button>
      ) : null}
    </div>
  );
}
