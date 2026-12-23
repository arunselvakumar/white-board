import type { Metadata } from "next";

import { viewerCan, viewerFlags } from "@/app/app/_lib/viewer-can";
import { viewerTimeZone } from "@/app/app/_lib/viewer-time-zone";
import { ProjectNoAccess } from "@/app/app/_components/projects/files/project-no-access";
import { EmployeesPage } from "@/app/app/staff/employees/_components/employees-page";
import { RECORD_FLAGS } from "@/lib/record-actions";

export const metadata: Metadata = { title: "Employees" };

export default async function Page() {
  const [actions, transfer, timeZone] = await Promise.all([
    viewerFlags("masters.labours", RECORD_FLAGS),
    // On any of their Projects; the route checks each Project.
    viewerCan("labour.labour", "transfer"),
    viewerTimeZone(),
  ]);
  if (!actions.read) return <ProjectNoAccess what="Employees" />;
  return (
    <EmployeesPage actions={{ ...actions, transfer }} timeZone={timeZone} />
  );
}
