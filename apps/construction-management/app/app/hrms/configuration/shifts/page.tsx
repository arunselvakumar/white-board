import type { Metadata } from "next";

import { viewerFlags } from "@/app/app/_lib/viewer-can";
import { ShiftsPage } from "@/app/app/hrms/configuration/shifts/_components/shifts-page";
import { HRMS_PATH, hrmsPage } from "@/lib/hrms-nav";
import { RECORD_FLAGS } from "@/lib/record-actions";

const HREF = `${HRMS_PATH}/configuration/shifts`;

export const metadata: Metadata = { title: hrmsPage(HREF).title };

/** Shift templates and rotations. */
export default async function ShiftsRoute() {
  const actions = await viewerFlags("hrms.shifts", RECORD_FLAGS);
  return <ShiftsPage actions={actions} />;
}
