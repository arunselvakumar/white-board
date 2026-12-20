import type { Metadata } from "next";

import { viewerFlags } from "@/app/app/_lib/viewer-can";
import { BranchesPage } from "@/app/app/hrms/configuration/branches/_components/branches-page";
import { HRMS_PATH, hrmsPage } from "@/lib/hrms-nav";
import { RECORD_FLAGS } from "@/lib/record-actions";

const HREF = `${HRMS_PATH}/configuration/branches`;

export const metadata: Metadata = { title: hrmsPage(HREF).title };

export default async function BranchesRoute() {
  const actions = await viewerFlags("hrms.settings", RECORD_FLAGS);
  return <BranchesPage actions={actions} />;
}
