import type { Metadata } from "next";

import { viewerFlags } from "@/app/app/_lib/viewer-can";
import { ProjectNoAccess } from "@/app/app/_components/projects/files/project-no-access";
import { PartyFormSkeleton } from "@/app/app/masters/_components/parties/parties-skeletons";
import { EditPartyScreen } from "@/app/app/masters/_components/parties/party-form";
import { PARTY_SCREENS } from "@/app/app/masters/_components/parties/party-screens";
import { QuerySuspense } from "@/components/query-suspense";

export const metadata: Metadata = { title: "Supplier" };

export default async function EditSupplierPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const can = await viewerFlags("masters.suppliers", ["read", "update"]);
  if (!can.read) return <ProjectNoAccess what="Suppliers" />;
  return (
    <QuerySuspense
      fallback={<PartyFormSkeleton screen={PARTY_SCREENS.suppliers} />}
    >
      <EditPartyScreen list="suppliers" id={id} canUpdate={can.update} />
    </QuerySuspense>
  );
}
