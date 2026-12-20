import type { Metadata } from "next";

import { viewerCan } from "@/app/app/_lib/viewer-can";
import { ProjectNoAccess } from "@/app/app/_components/projects/files/project-no-access";
import { NewMaterialScreen } from "@/app/app/masters/materials/_components/material-form";
import { MaterialFormSkeleton } from "@/app/app/_components/masters/masters-skeletons";
import { QuerySuspense } from "@/components/query-suspense";

export const metadata: Metadata = { title: "Add Material" };

export default async function NewMaterialPage() {
  if (!(await viewerCan("masters.materials", "create")))
    return <ProjectNoAccess what="adding Materials" />;
  return (
    <QuerySuspense fallback={<MaterialFormSkeleton title="Add Material" />}>
      <NewMaterialScreen />
    </QuerySuspense>
  );
}
