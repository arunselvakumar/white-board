import type { Metadata } from "next";

import {
  DuplicateRoleScreen,
  NewRoleScreen,
} from "@/app/app/staff/roles/_components/role-form";
import { RoleFormSkeleton } from "@/app/app/staff/roles/[id]/_components/roles-skeletons";
import { NoAccess } from "@/components/no-access";
import { QuerySuspense } from "@/components/query-suspense";

import { viewerRoleActions } from "../_lib/role-actions";

export const metadata: Metadata = { title: "Add Role" };

/** Add Role; `?from=<id>` fills it in from that Role, for Duplicate (ADR CM-0066). */
export default async function NewRolePage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string | string[] }>;
}) {
  const actions = await viewerRoleActions();
  if (!actions.create) return <NoAccess what="adding Roles" />;
  const { from } = await searchParams;
  const fromId =
    typeof from === "string" && /^[0-9a-f-]{36}$/i.test(from) ? from : null;
  if (fromId == null) return <NewRoleScreen />;
  return (
    <QuerySuspense fallback={<RoleFormSkeleton />}>
      <DuplicateRoleScreen fromId={fromId} />
    </QuerySuspense>
  );
}
