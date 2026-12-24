import { protectCompany } from "@repo/auth/construction/server";
import { prisma } from "@repo/construction-db";

import {
  can,
  type Flag,
  type MemberAccess,
  type MenuKey,
} from "@/src/shared-kernel/access";
import { loadMemberAccess } from "@/src/shared-kernel/access/prisma-access-reader";

/** The signed-in Team Member's access; null outside a Company. */
export async function viewerAccess(): Promise<MemberAccess | null> {
  const auth = await protectCompany();
  if (auth.workspaceId == null || auth.role == null) return null;
  return loadMemberAccess(prisma, {
    workspaceId: auth.workspaceId,
    userId: auth.userId,
    role: auth.role,
  });
}

/**
 * Whether the signed-in Team Member has a Flag on a Menu, for a page to
 * hide actions they can't take (ADR CM-0003). Only a hint for the screen:
 * every route checks again with `requireAccess`.
 */
export async function viewerCan(
  menu: MenuKey,
  flag: Flag,
  options: { projectId?: string } = {},
): Promise<boolean> {
  const access = await viewerAccess();
  return access != null && can(access, menu, flag, options);
}

/**
 * `viewerCan` for several Flags on one Menu, loading the viewer's access
 * once. Same hint-only rule: the routes check again.
 */
export async function viewerFlags<F extends Flag>(
  menu: MenuKey,
  flags: readonly F[],
): Promise<Record<F, boolean>> {
  const access = await viewerAccess();
  return Object.fromEntries(
    flags.map((flag) => [flag, access != null && can(access, menu, flag)]),
  ) as Record<F, boolean>;
}

/** Which menus the viewer may read, asked of one load of their access. */
export async function viewerReadable(
  options: { projectId?: string } = {},
): Promise<(menu: MenuKey) => boolean> {
  const access = await viewerAccess();
  return (menu) => access != null && can(access, menu, "read", options);
}
