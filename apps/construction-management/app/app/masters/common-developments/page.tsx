import type { Metadata } from "next";

import { viewerFlags } from "@/app/app/_lib/viewer-can";
import { ProjectNoAccess } from "@/app/app/_components/projects/files/project-no-access";
import { CommonDevelopmentsList } from "@/app/app/masters/_components/developments-list";
import { RECORD_FLAGS } from "@/lib/record-actions";

export const metadata: Metadata = { title: "Common Developments" };

export default async function CommonDevelopmentsPage() {
  const actions = await viewerFlags(
    "masters.common_developments",
    RECORD_FLAGS,
  );
  if (!actions.read) return <ProjectNoAccess what="Common Developments" />;
  return <CommonDevelopmentsList actions={actions} />;
}
