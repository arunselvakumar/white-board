import type { Metadata } from "next";

import { viewerCan, viewerFlags } from "@/app/app/_lib/viewer-can";
import { VendorAttendancePage } from "@/app/app/projects/[id]/attendance/vendors/_components/vendor-attendance-page";

export const metadata: Metadata = { title: "Vendor attendance" };

export default async function ProjectVendorAttendancePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [create, update, remove, vendor] = await Promise.all([
    viewerCan("labour.attendance", "create", { projectId: id }),
    viewerCan("labour.attendance", "update", { projectId: id }),
    viewerCan("labour.attendance", "delete", { projectId: id }),
    viewerFlags("masters.vendors", ["read", "update"]),
  ]);
  return (
    <div className="w-full max-w-6xl p-6">
      <VendorAttendancePage
        projectId={id}
        actions={{ create, update, delete: remove }}
        vendor={vendor}
      />
    </div>
  );
}
