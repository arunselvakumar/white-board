import type { Metadata } from "next";

import { viewerFlags } from "@/app/app/_lib/viewer-can";
import { ProjectNoAccess } from "@/app/app/_components/projects/files/project-no-access";
import { LabourCategoriesList } from "@/app/app/masters/_components/lookup-list";
import { RECORD_FLAGS } from "@/lib/record-actions";

export const metadata: Metadata = { title: "Labour Categories" };

export default async function LabourCategoriesPage() {
  const actions = await viewerFlags("masters.labour_categories", RECORD_FLAGS);
  if (!actions.read) return <ProjectNoAccess what="Labour Categories" />;
  return <LabourCategoriesList actions={actions} />;
}
