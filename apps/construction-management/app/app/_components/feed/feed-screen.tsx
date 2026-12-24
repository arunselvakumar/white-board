"use client";

import type { ReactNode } from "react";

import { ActivityFeedBoundary } from "@/app/app/_components/activity/activity-feed";
import { PageHeader } from "@/app/app/_components/app-shell/page-header";

import { FeedSummary } from "./feed-summary";

/**
 * The page both feeds share (ADR CM-0082 §5): the title with its filters,
 * the Types, the entries, and beside them today so far when there is room.
 */
export function FeedScreen({
  title,
  meta,
  filters,
  types,
  projectId,
  filterKey,
  children,
}: {
  title: string;
  meta: string;
  filters: ReactNode;
  types: ReactNode;
  /** A Project's Activity; null for the Feed. */
  projectId: string | null;
  /** Changes with the filter, which then starts with a fresh error state. */
  filterKey: string;
  children: ReactNode;
}) {
  return (
    <div className="@container w-full max-w-5xl p-6">
      <div className="space-y-5">
        <PageHeader title={title} meta={meta} actions={filters} />
        {types}
        <div className="grid items-start gap-11 @4xl:grid-cols-[minmax(0,1fr)_17rem]">
          <ActivityFeedBoundary key={filterKey}>
            {children}
          </ActivityFeedBoundary>
          <div className="hidden @4xl:block">
            <ActivityFeedBoundary>
              <FeedSummary projectId={projectId} />
            </ActivityFeedBoundary>
          </div>
        </div>
      </div>
    </div>
  );
}
