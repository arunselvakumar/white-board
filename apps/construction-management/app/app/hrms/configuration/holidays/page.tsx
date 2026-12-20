import type { Metadata } from "next";

import { viewerFlags } from "@/app/app/_lib/viewer-can";
import { HolidaysPage } from "@/app/app/hrms/configuration/holidays/_components/holidays-page";
import { HRMS_PATH, hrmsPage } from "@/lib/hrms-nav";
import { RECORD_FLAGS } from "@/lib/record-actions";

const HREF = `${HRMS_PATH}/configuration/holidays`;

export const metadata: Metadata = { title: hrmsPage(HREF).title };

export default async function HolidaysRoute() {
  const actions = await viewerFlags("hrms.holidays", RECORD_FLAGS);
  return <HolidaysPage actions={actions} />;
}
