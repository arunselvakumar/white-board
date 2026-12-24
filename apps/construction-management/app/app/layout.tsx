import { protectCompany } from "@repo/auth/construction/server";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import { GET as getOwnCheckIn } from "@/app/api/construction/labour/attendance/check-ins/me/route";
import { AppShell } from "@/app/app/_components/app-shell/app-shell";
import { PageViews } from "@/components/analytics/page-views";
import { QuerySuspense } from "@/components/query-suspense";
import {
  CHANGE_PASSWORD_PATH,
  mustChangePassword,
} from "@/lib/must-change-password";
import { pageViewSettings } from "@/src/composition/page-views";
import { OWN_CHECK_IN_PATH, ownCheckInQuery } from "@/src/queries/check-ins";
import { getQueryClient } from "@/src/queries/query-client";
import { prefetchRoute, routeHandler } from "@/src/queries/route-fetch";

import { viewerMenuAccess } from "./_lib/viewer-menu";

export default async function AppLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  const auth = await protectCompany();
  // A Temporary Password is replaced before anything else (ADR CM-0030 §8).
  if (mustChangePassword(auth)) redirect(CHANGE_PASSWORD_PATH);
  if (auth.workspaceId == null) redirect("/continue");
  const queryClient = getQueryClient();
  const [menuAccess, pageViews] = await Promise.all([
    viewerMenuAccess(),
    pageViewSettings(auth),
    // On the first render, so the page does not move down when the bar
    // arrives. A read that fails is left to the browser.
    prefetchRoute(queryClient, ownCheckInQuery, {
      [OWN_CHECK_IN_PATH]: routeHandler(getOwnCheckIn),
    }).catch(() => null),
  ]);

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <PageViews settings={pageViews} />
      <AppShell menuAccess={menuAccess}>
        <QuerySuspense serverFallback={null}>{children}</QuerySuspense>
      </AppShell>
    </HydrationBoundary>
  );
}
