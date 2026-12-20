import type { Metadata } from "next";

import { viewerCan } from "@/app/app/_lib/viewer-can";
import { ProjectNoAccess } from "@/app/app/_components/projects/files/project-no-access";
import { NewPartyScreen } from "@/app/app/masters/_components/parties/party-form";

export const metadata: Metadata = { title: "Add Supplier" };

export default async function NewSupplierPage() {
  if (!(await viewerCan("masters.suppliers", "create")))
    return <ProjectNoAccess what="adding Suppliers" />;
  return <NewPartyScreen list="suppliers" />;
}
