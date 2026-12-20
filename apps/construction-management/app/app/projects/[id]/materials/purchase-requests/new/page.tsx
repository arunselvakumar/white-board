import type { Metadata } from "next";

import { viewerCan } from "@/app/app/_lib/viewer-can";
import { PurchaseRequestWizard } from "@/app/app/projects/[id]/materials/purchase-requests/_components/purchase-request-wizard";

export const metadata: Metadata = { title: "Add Purchase Request" };

/**
 * Add Purchase Request. From Current Inventory (mode B) the chosen
 * materials come as `?materials=<id>,<id>`.
 */
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ materials?: string | string[] }>;
}) {
  const { id } = await params;
  const { materials } = await searchParams;
  const ids = (typeof materials === "string" ? materials : "")
    .split(",")
    .map((value) => value.trim())
    .filter((value) => value !== "")
    .slice(0, 200);
  const canCreateMaterials = await viewerCan("masters.materials", "create");
  return (
    <div className="w-full space-y-4">
      <h2 className="text-lg font-semibold">Add Purchase Request</h2>
      <PurchaseRequestWizard
        projectId={id}
        canCreateMaterials={canCreateMaterials}
        initialMaterialIds={ids}
      />
    </div>
  );
}
