import type { Metadata } from "next";

import { viewerFlags } from "@/app/app/_lib/viewer-can";
import { LeaveConfigurationPage } from "@/app/app/hrms/configuration/leave-types/_components/leave-configuration-page";
import { HRMS_PATH, hrmsPage } from "@/lib/hrms-nav";
import { RECORD_FLAGS } from "@/lib/record-actions";

export const metadata: Metadata = {
  title: hrmsPage(`${HRMS_PATH}/configuration/leave-types`).title,
};

export default async function LeaveTypesRoute() {
  const actions = await viewerFlags("hrms.leave_structures", RECORD_FLAGS);
  return <LeaveConfigurationPage actions={actions} />;
}
