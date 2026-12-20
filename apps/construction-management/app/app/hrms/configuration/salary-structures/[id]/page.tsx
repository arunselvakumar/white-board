import type { Metadata } from "next";

import { viewerCan } from "@/app/app/_lib/viewer-can";
import { EditSalaryStructureScreen } from "@/app/app/hrms/configuration/_components/salary-structure-form";

export const metadata: Metadata = { title: "Salary structure" };

export default async function EditSalaryStructurePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const canUpdate = await viewerCan("hrms.salary_structures", "update");
  return <EditSalaryStructureScreen id={id} canUpdate={canUpdate} />;
}
