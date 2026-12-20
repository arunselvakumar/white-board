import { redirect } from "next/navigation";

import { viewerReadable } from "@/app/app/_lib/viewer-can";
import {
  MATERIALS_TABS,
  materialsPath,
} from "@/app/app/_components/procurement/materials-hub/materials-tabs";

/** The Materials module opens on the first tab the viewer may read. */
export default async function MaterialsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const readable = await viewerReadable({ projectId: id });
  const tab =
    MATERIALS_TABS.find((item) => readable(item.menu)) ?? MATERIALS_TABS[0];
  redirect(materialsPath(id, tab.segment));
}
