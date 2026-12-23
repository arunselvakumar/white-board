import type { Metadata } from "next";

import { viewerCan, viewerFlags } from "@/app/app/_lib/viewer-can";
import { viewerTimeZone } from "@/app/app/_lib/viewer-time-zone";
import { ProjectNoAccess } from "@/app/app/_components/projects/files/project-no-access";
import { EmployeePage } from "@/app/app/staff/employees/[id]/_components/employee-page";
import { EmployeeFormSkeleton } from "@/app/app/staff/employees/_components/employees-skeletons";
import { QuerySuspense } from "@/components/query-suspense";

export const metadata: Metadata = { title: "Employee" };

export default async function EmployeeRoute({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [can, canAddCategory, timeZone] = await Promise.all([
    viewerFlags("masters.labours", ["read", "update"]),
    viewerCan("masters.labour_categories", "create"),
    viewerTimeZone(),
  ]);
  if (!can.read) return <ProjectNoAccess what="Employees" />;
  return (
    <QuerySuspense fallback={<EmployeeFormSkeleton />}>
      <EmployeePage
        id={id}
        canUpdate={can.update}
        canAddCategory={canAddCategory}
        timeZone={timeZone}
      />
    </QuerySuspense>
  );
}
