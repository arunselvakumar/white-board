import type { Metadata } from "next";

import { viewerCan } from "@/app/app/_lib/viewer-can";
import { HrmsSettingsForm } from "@/app/app/hrms/configuration/settings/_components/hrms-settings-form";

export const metadata: Metadata = { title: "Human Resources Settings" };

export default async function HrmsSettingsPage() {
  const canUpdate = await viewerCan("hrms.settings", "update");
  return <HrmsSettingsForm canUpdate={canUpdate} />;
}
