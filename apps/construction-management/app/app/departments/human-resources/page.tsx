import type { Metadata } from "next";

import { viewerMenuAccess } from "@/app/app/_lib/viewer-menu";
import { NoAccess } from "@/components/no-access";
import { HUMAN_RESOURCES, humanResourcesGroups } from "@/lib/departments-nav";

import { DepartmentPage } from "../_components/department-page";

export const metadata: Metadata = { title: HUMAN_RESOURCES.label };

/**
 * Human Resources (ADR CM-0046): Staff, then HRMS, a card per screen the
 * viewer's Role opens; a Role with none is told so.
 */
export default async function HumanResourcesPage() {
  const groups = humanResourcesGroups(await viewerMenuAccess());
  if (groups.length === 0) return <NoAccess what={HUMAN_RESOURCES.label} />;
  return (
    <DepartmentPage
      title={HUMAN_RESOURCES.label}
      meta="Your people on site and in the office, and their attendance, leave and salary."
      groups={groups}
    />
  );
}
