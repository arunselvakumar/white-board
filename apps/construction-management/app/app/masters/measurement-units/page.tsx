import type { Metadata } from "next";

import { viewerFlags } from "@/app/app/_lib/viewer-can";
import { ProjectNoAccess } from "@/app/app/_components/projects/files/project-no-access";
import { MeasurementUnitsList } from "@/app/app/masters/_components/material-master-lists";
import { RECORD_FLAGS } from "@/lib/record-actions";

export const metadata: Metadata = { title: "Measurement Units" };

export default async function MeasurementUnitsPage() {
  const actions = await viewerFlags("masters.units", RECORD_FLAGS);
  if (!actions.read) return <ProjectNoAccess what="Measurement Units" />;
  return <MeasurementUnitsList actions={actions} />;
}
