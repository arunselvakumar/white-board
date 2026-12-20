import type { Metadata } from "next";

import { viewerCan } from "@/app/app/_lib/viewer-can";
import { ProjectNoAccess } from "@/app/app/_components/projects/files/project-no-access";
import { NewVendorScreen } from "@/app/app/staff/vendors/_components/vendor-form";

export const metadata: Metadata = { title: "Add Vendor" };

export default async function NewVendorPage() {
  if (!(await viewerCan("masters.vendors", "create")))
    return <ProjectNoAccess what="adding Vendors" />;
  return <NewVendorScreen />;
}
