import type { Metadata } from "next";

import { viewerFlags } from "@/app/app/_lib/viewer-can";
import { ProjectNoAccess } from "@/app/app/_components/projects/files/project-no-access";
import { EditOtherPartyScreen } from "@/app/app/masters/other-parties/_components/other-party-form";

export const metadata: Metadata = { title: "Other Party" };

export default async function EditOtherPartyPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const can = await viewerFlags("masters.other_parties", ["read", "update"]);
  if (!can.read) return <ProjectNoAccess what="Other Parties" />;
  return <EditOtherPartyScreen id={id} canUpdate={can.update} />;
}
