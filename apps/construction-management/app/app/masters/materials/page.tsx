import type { Metadata } from "next";

import { viewerFlags } from "@/app/app/_lib/viewer-can";
import { ProjectNoAccess } from "@/app/app/_components/projects/files/project-no-access";
import { MaterialsList } from "@/app/app/masters/_components/material-master-lists";
import { RECORD_FLAGS } from "@/lib/record-actions";

export const metadata: Metadata = { title: "Materials" };

export default async function MaterialsPage() {
  const actions = await viewerFlags("masters.materials", RECORD_FLAGS);
  if (!actions.read) return <ProjectNoAccess what="Materials" />;
  return <MaterialsList actions={actions} />;
}
