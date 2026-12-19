import type { Metadata } from "next";

import { viewerFlags } from "@/app/app/_lib/viewer-can";
import { RolesNoAccess } from "@/app/app/staff/_components/roles-no-access";

import { GradesList } from "./_components/grades-list";

export const metadata: Metadata = { title: "Grades" };

/**
 * The Company's Grades and Levels (ADR CM-0056), under the Role's Employees
 * menu. Every route checks again.
 */
export default async function GradesPage() {
  const actions = await viewerFlags("masters.labours", [
    "read",
    "create",
    "update",
    "delete",
  ]);
  if (!actions.read) return <RolesNoAccess what="Grades" />;
  return <GradesList actions={actions} />;
}
