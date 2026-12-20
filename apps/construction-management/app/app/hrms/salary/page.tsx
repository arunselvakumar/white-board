import { redirect } from "next/navigation";

import { viewerMenuAccess } from "@/app/app/_lib/viewer-menu";
import { hrmsSectionHome } from "@/lib/hrms-nav";

/** Salary opens on My Salary, or the first page in it the Role opens. */
export default async function HrmsSalaryPage() {
  redirect(hrmsSectionHome(await viewerMenuAccess(), "salary"));
}
