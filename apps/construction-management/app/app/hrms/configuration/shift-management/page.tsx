import type { Metadata } from "next";

import { viewerCan } from "@/app/app/_lib/viewer-can";
import { ShiftManagementPage } from "@/app/app/hrms/configuration/shift-management/_components/shift-management-page";
import { HRMS_PATH, hrmsPage } from "@/lib/hrms-nav";

const HREF = `${HRMS_PATH}/configuration/shift-management`;

export const metadata: Metadata = { title: hrmsPage(HREF).title };

/** Shift assignments, each in force until changed. */
export default async function ShiftManagementRoute() {
  const canAssign = await viewerCan("hrms.shifts", "create");
  return <ShiftManagementPage canAssign={canAssign} />;
}
