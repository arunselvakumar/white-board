import type { Metadata } from "next";

import { viewerFlags } from "@/app/app/_lib/viewer-can";
import { ProjectNoAccess } from "@/app/app/_components/projects/files/project-no-access";
import { PartiesPage } from "@/app/app/masters/_components/parties/parties-page";
import { RECORD_FLAGS } from "@/lib/record-actions";

export const metadata: Metadata = { title: "Contractors" };

export default async function ContractorsPage() {
  const actions = await viewerFlags("masters.contractors", RECORD_FLAGS);
  if (!actions.read) return <ProjectNoAccess what="Contractors" />;
  return <PartiesPage list="contractors" actions={actions} />;
}
