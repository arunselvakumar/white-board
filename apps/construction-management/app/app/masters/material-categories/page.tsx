import type { Metadata } from "next";

import { viewerFlags } from "@/app/app/_lib/viewer-can";
import { ProjectNoAccess } from "@/app/app/_components/projects/files/project-no-access";
import { MaterialCategoriesList } from "@/app/app/masters/_components/material-master-lists";
import { RECORD_FLAGS } from "@/lib/record-actions";

export const metadata: Metadata = { title: "Material Categories" };

export default async function MaterialCategoriesPage() {
  const actions = await viewerFlags(
    "masters.material_categories",
    RECORD_FLAGS,
  );
  if (!actions.read) return <ProjectNoAccess what="Material Categories" />;
  return <MaterialCategoriesList actions={actions} />;
}
