import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { ProjectsHome } from "@/app/app/projects/_components/projects-home";
import { GET as listProjects } from "@/app/api/construction/projects/projects/route";
import { APP_HOME } from "@/lib/safe-redirect";
import { PROJECTS_API, projectsQuery } from "@/src/queries/projects";
import { getQueryClient } from "@/src/queries/query-client";
import { prefetchRoute } from "@/src/queries/route-fetch";

import { viewerFlags } from "../_lib/viewer-can";
import { viewerHomePath } from "../_lib/viewer-home";

export const metadata: Metadata = { title: "Projects" };

// The prefetch reads the request's Session cookie.
export const dynamic = "force-dynamic";

/**
 * The Projects home, where sign-in lands. A Team Member whose menu has no
 * Projects goes on to their own home (ADR CM-0059).
 */
export default async function ProjectsPage() {
  const home = await viewerHomePath();
  if (home !== APP_HOME) redirect(home);

  const queryClient = getQueryClient();
  const [can] = await Promise.all([
    viewerFlags("projects.project", ["create", "update"]),
    prefetchRoute(queryClient, projectsQuery, {
      [PROJECTS_API]: listProjects,
    }),
  ]);

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <ProjectsHome canCreate={can.create} canUpdate={can.update} />
    </HydrationBoundary>
  );
}
