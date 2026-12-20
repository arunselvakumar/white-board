import type { Metadata } from "next";

import { viewerFlags } from "@/app/app/_lib/viewer-can";
import { ProjectNoAccess } from "@/app/app/_components/projects/files/project-no-access";
import { GrnFieldsForm } from "@/app/app/settings/grn-fields/_components/grn-fields-form";
import { GrnFieldsSkeleton } from "@/app/app/settings/_components/settings-skeletons";
import { QuerySuspense } from "@/components/query-suspense";

export const metadata: Metadata = { title: "GRN fields" };

export default async function GrnFieldsPage() {
  const can = await viewerFlags("organization.settings", ["read", "update"]);
  if (!can.read) return <ProjectNoAccess what="GRN fields" />;
  return (
    <QuerySuspense fallback={<GrnFieldsSkeleton />}>
      <GrnFieldsForm canUpdate={can.update} />
    </QuerySuspense>
  );
}
