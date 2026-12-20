import type { Metadata } from "next";

import { viewerCan } from "@/app/app/_lib/viewer-can";
import { EmployeeAttendancePage } from "@/app/app/projects/[id]/attendance/employees/_components/employee-attendance-page";

export const metadata: Metadata = { title: "Employee attendance" };

export default async function ProjectEmployeeAttendancePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [create, update, remove] = await Promise.all([
    viewerCan("labour.attendance", "create", { projectId: id }),
    viewerCan("labour.attendance", "update", { projectId: id }),
    viewerCan("labour.attendance", "delete", { projectId: id }),
  ]);
  return (
    <div className="w-full max-w-6xl p-4 sm:p-6">
      <EmployeeAttendancePage
        projectId={id}
        actions={{ create, update, delete: remove }}
      />
    </div>
  );
}
