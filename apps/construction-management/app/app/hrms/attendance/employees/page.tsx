import type { Metadata } from "next";

import { viewerCan, viewerFlags } from "@/app/app/_lib/viewer-can";
import { AllEmployeesAttendancePage } from "@/app/app/hrms/attendance/employees/_components/all-employees-attendance-page";
import { HrmsNoAccess } from "@/app/app/hrms/_components/hrms-parts";
import { HRMS_PATH, hrmsPage } from "@/lib/hrms-nav";
import { RECORD_FLAGS } from "@/lib/record-actions";

const HREF = `${HRMS_PATH}/attendance/employees`;

export const metadata: Metadata = { title: hrmsPage(HREF).title };

/** Needs Read on both Attendance menus, as its routes do (ADR CM-0071). */
export default async function AllEmployeesAttendanceRoute() {
  const [canOpenHrms, actions, canAddEmployee] = await Promise.all([
    viewerCan("hrms.attendance", "read"),
    viewerFlags("labour.attendance", RECORD_FLAGS),
    viewerCan("masters.labours", "create"),
  ]);
  if (!canOpenHrms || !actions.read)
    return <HrmsNoAccess what="every Employee's attendance" />;
  return (
    <AllEmployeesAttendancePage
      actions={actions}
      canAddEmployee={canAddEmployee}
    />
  );
}
