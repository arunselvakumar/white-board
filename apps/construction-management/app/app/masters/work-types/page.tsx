import type { Metadata } from "next";

import { viewerFlags } from "@/app/app/_lib/viewer-can";
import { ProjectNoAccess } from "@/app/app/_components/projects/files/project-no-access";
import { WorkTypesList } from "@/app/app/masters/work-types/_components/work-types-list";
import { RECORD_FLAGS } from "@/lib/record-actions";

export const metadata: Metadata = { title: "Work Types" };

export default async function WorkTypesPage() {
  const actions = await viewerFlags("masters.work_types", RECORD_FLAGS);
  if (!actions.read) return <ProjectNoAccess what="Work Types" />;
  return <WorkTypesList actions={actions} />;
}
