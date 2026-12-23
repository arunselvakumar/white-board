import type { RoleActions } from "@/app/app/staff/roles/_components/role-actions";

import { viewerCan, viewerFlags } from "../../../_lib/viewer-can";

/** What the viewer may do on Role Management, for the pages to hide the rest. */
export async function viewerRoleActions(): Promise<RoleActions> {
  const [flags, employees] = await Promise.all([
    viewerFlags("organization.roles", ["read", "create", "update", "delete"]),
    viewerCan("masters.labours", "read"),
  ]);
  return {
    ...flags,
    employees,
    read: flags.read || (await viewerCan("organization.team_members", "read")),
  };
}
