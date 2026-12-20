import { redirect } from "next/navigation";

import { viewerReadable } from "@/app/app/_lib/viewer-can";
import {
  EQUIPMENT_TABS,
  equipmentModulePath,
} from "@/app/app/_components/site-work/equipment/equipment-tabs";

/** The Equipment module opens on the first tab the viewer may read. */
export default async function EquipmentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const readable = await viewerReadable({ projectId: id });
  const tab =
    EQUIPMENT_TABS.find((item) => item.menus.some(readable)) ??
    EQUIPMENT_TABS[0];
  redirect(equipmentModulePath(id, tab.segment));
}
