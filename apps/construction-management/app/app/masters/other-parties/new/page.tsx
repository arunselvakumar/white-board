import type { Metadata } from "next";

import { viewerCan } from "@/app/app/_lib/viewer-can";
import { ProjectNoAccess } from "@/app/app/_components/projects/files/project-no-access";
import { NewOtherPartyScreen } from "@/app/app/masters/other-parties/_components/other-party-form";

export const metadata: Metadata = { title: "Add Other Party" };

export default async function NewOtherPartyPage() {
  if (!(await viewerCan("masters.other_parties", "create")))
    return <ProjectNoAccess what="adding Other Parties" />;
  return <NewOtherPartyScreen />;
}
