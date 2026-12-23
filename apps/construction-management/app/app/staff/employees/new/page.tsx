import type { Metadata } from "next";

import { NoAccess } from "@/components/no-access";
import { NewEmployeeScreen } from "@/app/app/staff/employees/_components/employee-form";
import { EmployeeFormSkeleton } from "@/app/app/staff/employees/_components/employees-skeletons";
import { QuerySuspense } from "@/components/query-suspense";

import { viewerCan, viewerFlags } from "../../../_lib/viewer-can";
import { viewerTimeZone } from "../../../_lib/viewer-time-zone";

export const metadata: Metadata = { title: "Add Employee" };

/**
 * The Bank card needs Financial on Employees (`masters.labours`).
 * `?roleId=` starts on that Role with Can sign in on: the Marketing team's
 * Add Marketing Person (ADR CM-0062 §1).
 */
export default async function NewEmployeePage({
  searchParams,
}: {
  searchParams: Promise<{ roleId?: string | string[] }>;
}) {
  const { roleId } = await searchParams;
  const can = await viewerFlags("masters.labours", ["create", "financial"]);
  if (!can.create) return <NoAccess what="adding Employees" />;
  return (
    <QuerySuspense fallback={<EmployeeFormSkeleton />}>
      <NewEmployeeScreen
        canSeeBank={can.financial}
        canAddCategory={await viewerCan("masters.labour_categories", "create")}
        timeZone={await viewerTimeZone()}
        roleId={typeof roleId === "string" ? roleId : undefined}
      />
    </QuerySuspense>
  );
}
