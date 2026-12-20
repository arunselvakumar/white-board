import type { Metadata } from "next";

import { AllEmployeesAttendancePage } from "@/app/app/hrms/attendance/employees/_components/all-employees-attendance-page";
import { HRMS_PATH, hrmsPage } from "@/lib/hrms-nav";

const HREF = `${HRMS_PATH}/attendance/employees`;

export const metadata: Metadata = { title: hrmsPage(HREF).title };

export default function AllEmployeesAttendanceRoute() {
  return <AllEmployeesAttendancePage />;
}
