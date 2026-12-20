import type { Metadata } from "next";

import { viewerFlags } from "@/app/app/_lib/viewer-can";
import { ProjectNoAccess } from "@/app/app/_components/projects/files/project-no-access";
import { VendorsPage } from "@/app/app/staff/vendors/_components/vendors-page";
import { RECORD_FLAGS } from "@/lib/record-actions";

export const metadata: Metadata = { title: "Vendors" };

export default async function VendorsMasterPage() {
  const actions = await viewerFlags("masters.vendors", RECORD_FLAGS);
  if (!actions.read) return <ProjectNoAccess what="Vendors" />;
  return <VendorsPage actions={actions} />;
}
