import { redirect } from "next/navigation";

import { viewerMenuAccess } from "@/app/app/_lib/viewer-menu";
import { hrmsSectionHome } from "@/lib/hrms-nav";

/** Leave opens on My Leaves, or the first page in it the Role opens. */
export default async function HrmsLeavePage() {
  redirect(hrmsSectionHome(await viewerMenuAccess(), "leave"));
}
