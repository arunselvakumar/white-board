import type { Metadata } from "next";

import { viewerFlags } from "@/app/app/_lib/viewer-can";
import { ProjectNoAccess } from "@/app/app/_components/projects/files/project-no-access";
import { EditMaterialScreen } from "@/app/app/masters/materials/_components/material-form";
import { MaterialFormSkeleton } from "@/app/app/_components/masters/masters-skeletons";
import { QuerySuspense } from "@/components/query-suspense";

export const metadata: Metadata = { title: "Material" };

export default async function EditMaterialPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const can = await viewerFlags("masters.materials", ["read", "update"]);
  if (!can.read) return <ProjectNoAccess what="Materials" />;
  return (
    <QuerySuspense fallback={<MaterialFormSkeleton />}>
      <EditMaterialScreen id={id} canUpdate={can.update} />
    </QuerySuspense>
  );
}
