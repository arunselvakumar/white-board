import type { Metadata } from "next";

import { viewerCan } from "@/app/app/_lib/viewer-can";
import { ProjectNoAccess } from "@/app/app/_components/projects/files/project-no-access";
import { EditProjectSkeleton } from "@/app/app/projects/_components/projects-skeletons";
import { QuerySuspense } from "@/components/query-suspense";

import { ProjectEditScreen } from "@/app/app/projects/[id]/edit/_components/project-edit-screen";

export const metadata: Metadata = { title: "Edit Project" };

export default async function EditProjectPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!(await viewerCan("projects.project", "update", { projectId: id })))
    return <ProjectNoAccess what="editing this Project" />;
  return (
    <QuerySuspense fallback={<EditProjectSkeleton />}>
      <ProjectEditScreen
        id={id}
        canDelete={await viewerCan("projects.project", "delete", {
          projectId: id,
        })}
      />
    </QuerySuspense>
  );
}
