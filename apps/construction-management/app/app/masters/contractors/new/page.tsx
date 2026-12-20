import type { Metadata } from "next";

import { viewerCan } from "@/app/app/_lib/viewer-can";
import { ProjectNoAccess } from "@/app/app/_components/projects/files/project-no-access";
import { NewPartyScreen } from "@/app/app/masters/_components/parties/party-form";

export const metadata: Metadata = { title: "Add Contractor" };

export default async function NewContractorPage() {
  if (!(await viewerCan("masters.contractors", "create")))
    return <ProjectNoAccess what="adding Contractors" />;
  return <NewPartyScreen list="contractors" />;
}
