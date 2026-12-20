import type { Metadata } from "next";

import { viewerFlags } from "@/app/app/_lib/viewer-can";
import { ProjectNoAccess } from "@/app/app/_components/projects/files/project-no-access";
import { BackdatedEntryForm } from "@/app/app/settings/backdated-entry/_components/backdated-entry-form";
import { BackdatedEntrySkeleton } from "@/app/app/settings/_components/settings-skeletons";
import { QuerySuspense } from "@/components/query-suspense";

export const metadata: Metadata = { title: "Back-dated Entry" };

export default async function BackdatedEntryPage() {
  const can = await viewerFlags("organization.settings", ["read", "update"]);
  if (!can.read) return <ProjectNoAccess what="Back-dated Entry" />;
  return (
    <QuerySuspense fallback={<BackdatedEntrySkeleton />}>
      <BackdatedEntryForm canUpdate={can.update} />
    </QuerySuspense>
  );
}
