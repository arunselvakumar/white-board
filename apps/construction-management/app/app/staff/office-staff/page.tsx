import type { Metadata } from "next";

import { NoAccess } from "@/components/no-access";
import { TeamMembersPage } from "@/app/app/staff/office-staff/_components/team-members-page";

import { RECORD_FLAGS } from "@/lib/record-actions";

import { viewerFlags } from "../../_lib/viewer-can";

export const metadata: Metadata = { title: "Office Staff" };

export default async function Page() {
  const actions = await viewerFlags("organization.team_members", RECORD_FLAGS);
  if (!actions.read) return <NoAccess what="Office Staff" />;
  return <TeamMembersPage actions={actions} />;
}
