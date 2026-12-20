import type { Metadata } from "next";

import { viewerCan, viewerFlags } from "@/app/app/_lib/viewer-can";
import { AllEmployeesAttendancePage } from "@/app/app/hrms/attendance/employees/_components/all-employees-attendance-page";
import { HRMS_PATH, hrmsPage } from "@/lib/hrms-nav";
import { RECORD_FLAGS } from "@/lib/record-actions";

const HREF = `${HRMS_PATH}/attendance/employees`;

export const metadata: Metadata = { title: hrmsPage(HREF).title };

export default async function AllEmployeesAttendanceRoute() {
  const [actions, canAddEmployee] = await Promise.all([
    viewerFlags("labour.attendance", RECORD_FLAGS),
    viewerCan("masters.labours", "create"),
  ]);
  return (
    <AllEmployeesAttendancePage
      actions={actions}
      canAddEmployee={canAddEmployee}
    />
  );
}
