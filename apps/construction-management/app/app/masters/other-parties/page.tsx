import type { Metadata } from "next";

import { viewerFlags } from "@/app/app/_lib/viewer-can";
import { ProjectNoAccess } from "@/app/app/_components/projects/files/project-no-access";
import { OtherPartiesPage } from "@/app/app/masters/other-parties/_components/other-parties-page";
import { RECORD_FLAGS } from "@/lib/record-actions";

export const metadata: Metadata = { title: "Other Parties" };

export default async function OtherPartiesMasterPage() {
  const actions = await viewerFlags("masters.other_parties", RECORD_FLAGS);
  if (!actions.read) return <ProjectNoAccess what="Other Parties" />;
  return <OtherPartiesPage actions={actions} />;
}
