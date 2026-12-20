import type { Metadata } from "next";

import { viewerFlags } from "@/app/app/_lib/viewer-can";
import { SalaryStructuresList } from "@/app/app/hrms/configuration/salary-structures/_components/salary-structures-list";
import { HRMS_PATH, hrmsPage } from "@/lib/hrms-nav";
import { RECORD_FLAGS } from "@/lib/record-actions";

const HREF = `${HRMS_PATH}/configuration/salary-structures`;

export const metadata: Metadata = { title: hrmsPage(HREF).title };

export default async function SalaryStructuresPage() {
  const actions = await viewerFlags("hrms.salary_structures", RECORD_FLAGS);
  return <SalaryStructuresList actions={actions} />;
}
