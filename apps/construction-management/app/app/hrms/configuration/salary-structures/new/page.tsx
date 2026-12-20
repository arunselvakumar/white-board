import type { Metadata } from "next";

import { viewerCan } from "@/app/app/_lib/viewer-can";
import { ProjectNoAccess } from "@/app/app/_components/projects/files/project-no-access";
import { NewSalaryStructureScreen } from "@/app/app/hrms/configuration/_components/salary-structure-form";

export const metadata: Metadata = { title: "Add salary structure" };

export default async function NewSalaryStructurePage() {
  if (!(await viewerCan("hrms.salary_structures", "create")))
    return <ProjectNoAccess what="adding salary structures" />;
  return <NewSalaryStructureScreen />;
}
