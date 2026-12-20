import type { Metadata } from "next";

import { RolesList } from "@/app/app/staff/roles/_components/roles-list";
import { NoAccess } from "@/components/no-access";

import { viewerRoleActions } from "./_lib/role-actions";

export const metadata: Metadata = { title: "Role Management" };

export default async function RolesPage() {
  const actions = await viewerRoleActions();
  if (!actions.read) return <NoAccess what="Role Management" />;
  return <RolesList actions={actions} />;
}
