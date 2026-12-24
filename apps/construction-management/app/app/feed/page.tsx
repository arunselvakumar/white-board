import { prisma } from "@repo/construction-db";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import type { Metadata } from "next";

import {
  feedFilter,
  loadFeedSearch,
} from "@/app/app/_components/activity/activity-search-params";
import { ProjectNoAccess } from "@/app/app/_components/projects/files/project-no-access";
import { viewerAccess } from "@/app/app/_lib/viewer-can";
import { FeedPage } from "@/app/app/feed/_components/feed-page";
import { GET as getFeed } from "@/app/api/construction/reporting/feed/route";
import { GET as getSummary } from "@/app/api/construction/reporting/feed/summary/route";
import { feedTypesFor } from "@/src/composition/feed";
import {
  FEED_API,
  FEED_SUMMARY_API,
  feedQuery,
  feedSummaryQuery,
} from "@/src/queries/activity";
import { getQueryClient } from "@/src/queries/query-client";
import {
  prefetchInfiniteRoute,
  prefetchRoute,
  routeHandler,
} from "@/src/queries/route-fetch";
import { can } from "@/src/shared-kernel/access";
import { companyTimezone } from "@/src/shared-kernel/company-today";

export const metadata: Metadata = { title: "Feed" };

// The prefetch reads the request's Session cookie.
export const dynamic = "force-dynamic";

const ROUTES = {
  [FEED_API]: routeHandler(getFeed),
  [FEED_SUMMARY_API]: routeHandler(getSummary),
};

/**
 * The Feed (ADR CM-0080, CM-0082), behind Feed Read and Project Read.
 * Prefetches the first page, filtered as the address says, and today so far
 * (ADR-0052).
 */
export default async function FeedRoute({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [access, search] = await Promise.all([
    viewerAccess(),
    loadFeedSearch(searchParams),
  ]);
  if (
    access == null ||
    !can(access, "reporting.feed", "read") ||
    !can(access, "projects.project", "read")
  )
    return <ProjectNoAccess what="the Feed" />;
  const queryClient = getQueryClient();
  const [timeZone] = await Promise.all([
    companyTimezone(prisma, access.workspaceId),
    prefetchInfiniteRoute(queryClient, feedQuery(feedFilter(search)), ROUTES),
    prefetchRoute(queryClient, feedSummaryQuery(null), ROUTES),
  ]);

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <FeedPage types={feedTypesFor(access)} timeZone={timeZone} />
    </HydrationBoundary>
  );
}
