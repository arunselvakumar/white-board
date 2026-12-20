import type { Metadata } from "next";

import { viewerCan, viewerFlags } from "@/app/app/_lib/viewer-can";
import { EmployeeSalaryGrid } from "@/app/app/hrms/configuration/employees/_components/employee-salary-grid";
import { HRMS_PATH, hrmsPage } from "@/lib/hrms-nav";

const HREF = `${HRMS_PATH}/configuration/employees`;

export const metadata: Metadata = { title: hrmsPage(HREF).title };

/** Each member's salary set-up. */
export default async function EmployeesPage() {
  const [can, canAddStructure] = await Promise.all([
    viewerFlags("hrms.employees", ["create", "update"]),
    viewerCan("hrms.salary_structures", "create"),
  ]);
  return (
    <EmployeeSalaryGrid
      canSet={can.create}
      canChange={can.update}
      canAddStructure={canAddStructure}
    />
  );
}
