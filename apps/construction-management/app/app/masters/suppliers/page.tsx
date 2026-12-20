import type { Metadata } from "next";

import { viewerFlags } from "@/app/app/_lib/viewer-can";
import { ProjectNoAccess } from "@/app/app/_components/projects/files/project-no-access";
import { PartiesPage } from "@/app/app/masters/_components/parties/parties-page";
import { RECORD_FLAGS } from "@/lib/record-actions";

export const metadata: Metadata = { title: "Suppliers" };

export default async function SuppliersPage() {
  const actions = await viewerFlags("masters.suppliers", RECORD_FLAGS);
  if (!actions.read) return <ProjectNoAccess what="Suppliers" />;
  return <PartiesPage list="suppliers" actions={actions} />;
}
