import { redirect } from "next/navigation";

import { viewerMenuAccess } from "@/app/app/_lib/viewer-menu";
import { EMPLOYEES_PATH, staffSections } from "@/lib/staff-nav";

/** Staff opens on Employees, or the first screen in it the Role opens. */
export default async function StaffArea() {
  const [first] = staffSections(await viewerMenuAccess());
  redirect(first?.href ?? EMPLOYEES_PATH);
}
