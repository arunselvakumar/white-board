import type { Metadata } from "next";

import { viewerFlags } from "@/app/app/_lib/viewer-can";
import { ProjectNoAccess } from "@/app/app/_components/projects/files/project-no-access";
import { AmenitiesList } from "@/app/app/masters/_components/developments-list";
import { RECORD_FLAGS } from "@/lib/record-actions";

export const metadata: Metadata = { title: "Amenities" };

export default async function AmenitiesPage() {
  const actions = await viewerFlags("masters.amenities", RECORD_FLAGS);
  if (!actions.read) return <ProjectNoAccess what="Amenities" />;
  return <AmenitiesList actions={actions} />;
}
