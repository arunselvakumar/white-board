import type { Metadata } from "next";

import {
  DuplicateRoleScreen,
  NewDepartmentRoleScreen,
  NewRoleScreen,
} from "@/app/app/staff/roles/_components/role-form";
import { RoleFormSkeleton } from "@/app/app/staff/roles/[id]/_components/roles-skeletons";
import { NoAccess } from "@/components/no-access";
import { QuerySuspense } from "@/components/query-suspense";

import { viewerRoleActions } from "../_lib/role-actions";

export const metadata: Metadata = { title: "Add Role" };

function idOf(param: string | string[] | undefined): string | null {
  return typeof param === "string" && /^[0-9a-f-]{36}$/i.test(param)
    ? param
    : null;
}

/**
 * Add Role; `?from=<id>` fills it in from that Role, for Duplicate (ADR
 * CM-0066), and `?department=<id>` fills in that Department (ADR CM-0069).
 */
export default async function NewRolePage({
  searchParams,
}: {
  searchParams: Promise<{
    from?: string | string[];
    department?: string | string[];
  }>;
}) {
  const actions = await viewerRoleActions();
  if (!actions.create) return <NoAccess what="adding Roles" />;
  const { from, department } = await searchParams;
  const fromId = idOf(from);
  const departmentId = idOf(department);
  if (fromId == null)
    return departmentId == null ? (
      <NewRoleScreen />
    ) : (
      <NewDepartmentRoleScreen departmentId={departmentId} />
    );
  return (
    <QuerySuspense fallback={<RoleFormSkeleton />}>
      <DuplicateRoleScreen fromId={fromId} />
    </QuerySuspense>
  );
}
