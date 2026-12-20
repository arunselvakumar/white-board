import { redirect } from "next/navigation";

import { viewerMenuAccess } from "@/app/app/_lib/viewer-menu";
import { hrmsSectionHome } from "@/lib/hrms-nav";

/** Configuration opens on Settings, or the first page in it the Role opens. */
export default async function HrmsConfigurationPage() {
  redirect(hrmsSectionHome(await viewerMenuAccess(), "configuration"));
}
