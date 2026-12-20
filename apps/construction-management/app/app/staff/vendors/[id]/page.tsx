import type { Metadata } from "next";

import { viewerFlags } from "@/app/app/_lib/viewer-can";
import { ProjectNoAccess } from "@/app/app/_components/projects/files/project-no-access";
import { QuerySuspense } from "@/components/query-suspense";
import { VendorPage } from "@/app/app/staff/vendors/[id]/_components/vendor-page";
import { VendorFormSkeleton } from "@/app/app/staff/vendors/_components/vendors-skeletons";

export const metadata: Metadata = { title: "Vendor" };

export default async function EditVendorPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const can = await viewerFlags("masters.vendors", ["read", "update"]);
  if (!can.read) return <ProjectNoAccess what="Vendors" />;
  return (
    <QuerySuspense fallback={<VendorFormSkeleton />}>
      <VendorPage id={id} canUpdate={can.update} />
    </QuerySuspense>
  );
}
