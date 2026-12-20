import { redirect } from "next/navigation";

import { viewerMenuAccess } from "@/app/app/_lib/viewer-menu";
import { hrmsSectionHome } from "@/lib/hrms-nav";

/** Attendance opens on My Attendance, or the first page in it the Role opens. */
export default async function HrmsAttendancePage() {
  redirect(hrmsSectionHome(await viewerMenuAccess(), "attendance"));
}
