import type { Metadata } from "next";

import { viewerFlags } from "@/app/app/_lib/viewer-can";
import { ProjectNoAccess } from "@/app/app/_components/projects/files/project-no-access";
import { BillingAddressesManager } from "@/app/app/settings/billing-addresses/_components/billing-addresses-manager";
import { BillingAddressesSkeleton } from "@/app/app/settings/_components/settings-skeletons";
import { QuerySuspense } from "@/components/query-suspense";
import { RECORD_FLAGS } from "@/lib/record-actions";

export const metadata: Metadata = { title: "Billing addresses" };

export default async function BillingAddressesPage() {
  const can = await viewerFlags("organization.settings", RECORD_FLAGS);
  if (!can.read) return <ProjectNoAccess what="Billing addresses" />;
  return (
    <QuerySuspense fallback={<BillingAddressesSkeleton />}>
      <BillingAddressesManager actions={can} />
    </QuerySuspense>
  );
}
