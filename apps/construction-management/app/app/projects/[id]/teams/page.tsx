import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import type { Metadata } from "next";
import { z } from "zod";

import { viewerCan, viewerFlags } from "@/app/app/_lib/viewer-can";
import { TEAM_TABS } from "@/app/app/projects/[id]/teams/_components/team-tabs";
import { ProjectResourcesPage } from "@/app/app/projects/[id]/teams/_components/project-resources-page";
import { RESOURCES_STEP } from "@/app/app/projects/_components/resources/resources-step";
import { GET as listProjectEmployees } from "@/app/api/construction/projects/projects/[id]/resources/employees/route";
import { GET as readResources } from "@/app/api/construction/projects/projects/[id]/resources/route";
import {
  ALL_ROLES,
  OTHER_ROLES,
  PROJECT_EMPLOYEES_API,
  RESOURCES_API,
  projectEmployeesQuery,
  projectResourcesQuery,
} from "@/src/queries/project-resources";
import { getQueryClient } from "@/src/queries/query-client";
import { prefetchRoute, routeHandler } from "@/src/queries/route-fetch";

export const metadata: Metadata = { title: "Teams" };

// The prefetch reads the request's Session cookie.
export const dynamic = "force-dynamic";

type Param = string | string[] | undefined;

/** The Employees lists the address opens on: none on another tab. */
function employeeListsFor(tab: Param, role: Param): string[] {
  if (TEAM_TABS.some((key) => key !== "employees" && key === tab)) return [];
  // All comes too: it shows when the Role is no longer one of the tabs.
  const picked =
    typeof role === "string" &&
    (role === OTHER_ROLES || z.uuid().safeParse(role).success);
  return picked ? [ALL_ROLES, role] : [ALL_ROLES];
}

/**
 * The Project's Teams; `?step=teams` right after Add Project shows
 * it as the wizard's second step.
 */
export default async function ProjectResourcesRoute({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ step?: Param; tab?: Param; role?: Param }>;
}) {
  const [{ id }, { step, tab, role }] = await Promise.all([
    params,
    searchParams,
  ]);
  const queryClient = getQueryClient();
  const routes = {
    [RESOURCES_API]: routeHandler(readResources),
    [PROJECT_EMPLOYEES_API]: routeHandler(listProjectEmployees),
  };
  const [
    canEdit,
    canReadEmployees,
    canTransfer,
    contractors,
    suppliers,
    vendors,
  ] = await Promise.all([
    viewerCan("projects.project", "update", { projectId: id }),
    viewerCan("masters.labours", "read"),
    viewerCan("labour.labour", "transfer", { projectId: id }),
    viewerFlags("masters.contractors", ["read", "create"]),
    viewerFlags("masters.suppliers", ["read", "create"]),
    viewerFlags("masters.vendors", ["read", "create"]),
    prefetchRoute(queryClient, projectResourcesQuery(id), routes),
    ...employeeListsFor(tab, role).map((key) =>
      prefetchRoute(queryClient, projectEmployeesQuery(id, key), routes),
    ),
  ]);
  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <ProjectResourcesPage
        projectId={id}
        canEdit={canEdit}
        canReadEmployees={canReadEmployees}
        canOpenSections={{
          contractors: contractors.read,
          suppliers: suppliers.read,
          vendors: vendors.read,
        }}
        canAddToSections={{
          contractors: contractors.create,
          suppliers: suppliers.create,
          vendors: vendors.create,
        }}
        canTransfer={canTransfer}
        wizard={step === RESOURCES_STEP}
      />
    </HydrationBoundary>
  );
}
