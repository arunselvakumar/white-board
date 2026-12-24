import { protectCompany } from "@repo/auth/construction/server";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import type { Metadata } from "next";

import { loadFeedFilter } from "@/app/app/_components/activity/activity-search-params";
import { ProjectNoAccess } from "@/app/app/_components/projects/files/project-no-access";
import { viewerReadable } from "@/app/app/_lib/viewer-can";
import { FeedPage } from "@/app/app/feed/_components/feed-page";
import { GET as getFeed } from "@/app/api/construction/reporting/feed/route";
import { FEED_API, feedQuery } from "@/src/queries/activity";
import { getQueryClient } from "@/src/queries/query-client";
import { prefetchInfiniteRoute, routeHandler } from "@/src/queries/route-fetch";

export const metadata: Metadata = { title: "Feed" };

// The prefetch reads the request's Session cookie.
export const dynamic = "force-dynamic";

const ROUTES = { [FEED_API]: routeHandler(getFeed) };

/**
 * The Feed (ADR CM-0080), behind Feed Read and Project Read. Prefetches the
 * first page, filtered as the address says (ADR-0052).
 */
export default async function FeedRoute({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [auth, readable] = await Promise.all([
    protectCompany(),
    viewerReadable(),
  ]);
  if (!readable("reporting.feed") || !readable("projects.project"))
    return <ProjectNoAccess what="the Feed" />;
  const owner = auth.role === "owner";
  const filter = await loadFeedFilter(searchParams, owner);
  const queryClient = getQueryClient();
  await prefetchInfiniteRoute(queryClient, feedQuery(filter), ROUTES);

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <FeedPage owner={owner} />
    </HydrationBoundary>
  );
}
