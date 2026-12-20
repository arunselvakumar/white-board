import type { Metadata } from "next";

import { viewerFlags } from "@/app/app/_lib/viewer-can";
import { ProjectNoAccess } from "@/app/app/_components/projects/files/project-no-access";
import { TermsConditionsList } from "@/app/app/masters/_components/material-master-lists";
import { RECORD_FLAGS } from "@/lib/record-actions";

export const metadata: Metadata = { title: "Terms & Conditions" };

export default async function TermsConditionsPage() {
  const actions = await viewerFlags("masters.terms_conditions", RECORD_FLAGS);
  if (!actions.read) return <ProjectNoAccess what="Terms & Conditions" />;
  return <TermsConditionsList actions={actions} />;
}
