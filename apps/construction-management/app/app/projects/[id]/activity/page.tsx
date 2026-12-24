import { prisma } from "@repo/construction-db";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import type { Metadata } from "next";

import {
  loadProjectActivitySearch,
  projectActivityFilter,
} from "@/app/app/_components/activity/activity-search-params";
import { ProjectNoAccess } from "@/app/app/_components/projects/files/project-no-access";
import { viewerAccess } from "@/app/app/_lib/viewer-can";
import { ProjectActivityPage } from "@/app/app/projects/[id]/activity/_components/project-activity-page";
import { GET as getActivity } from "@/app/api/construction/projects/projects/[id]/activity/route";
import { GET as getSummary } from "@/app/api/construction/projects/projects/[id]/activity/summary/route";
import { projectActivityTypesFor } from "@/src/composition/project-activity";
import { feedSummaryQuery, projectActivityQuery } from "@/src/queries/activity";
import { PROJECTS_API } from "@/src/queries/projects";
import { getQueryClient } from "@/src/queries/query-client";
import {
  prefetchInfiniteRoute,
  prefetchRoute,
  routeHandler,
} from "@/src/queries/route-fetch";
import { can } from "@/src/shared-kernel/access";
import { companyTimezone } from "@/src/shared-kernel/company-today";

export const metadata: Metadata = { title: "Activity" };

// The prefetch reads the request's Session cookie.
export const dynamic = "force-dynamic";

const ROUTES = {
  [`${PROJECTS_API}/[id]/activity`]: routeHandler(getActivity),
  [`${PROJECTS_API}/[id]/activity/summary`]: routeHandler(getSummary),
};

/**
 * Project → Activity (ADR CM-0038 §4, CM-0082). Prefetches the first page,
 * filtered as the address says, and today so far (ADR-0052); the layout
 * prefetches the shell's.
 */
export default async function ProjectActivityRoute({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ id }, search, access] = await Promise.all([
    params,
    loadProjectActivitySearch(searchParams),
    viewerAccess(),
  ]);
  if (
    access == null ||
    !can(access, "projects.project", "read", { projectId: id })
  )
    return <ProjectNoAccess what="Activity" />;
  const queryClient = getQueryClient();
  const [timeZone] = await Promise.all([
    companyTimezone(prisma, access.workspaceId),
    prefetchInfiniteRoute(
      queryClient,
      projectActivityQuery(id, projectActivityFilter(search)),
      ROUTES,
    ),
    prefetchRoute(queryClient, feedSummaryQuery(id), ROUTES),
  ]);

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <ProjectActivityPage
        projectId={id}
        types={projectActivityTypesFor(access)}
        timeZone={timeZone}
      />
    </HydrationBoundary>
  );
}
