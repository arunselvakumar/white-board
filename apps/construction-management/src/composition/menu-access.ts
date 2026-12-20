import { prisma } from "@repo/construction-db";

import { OWNER_MENU_ACCESS, type MenuAccess } from "@/lib/menu-access";
import { PrismaEmployeeDirectory } from "@/src/hrms/infrastructure/prisma-directories";
import { loadMemberAccess } from "@/src/shared-kernel/access/prisma-access-reader";

export type ViewerMenu = {
  access: MenuAccess;
  memberType: "normal" | "hrms" | null;
};

/**
 * What a Team Member's Role opens in the menus (ADR CM-0059), and their
 * type. An HRMS Team Member has no Projects (ADR CM-0002), so Projects is
 * never in their menu, whatever the Role says.
 */
export async function loadMenuAccess(session: {
  workspaceId: string;
  userId: string;
  role: "owner" | "member";
}): Promise<ViewerMenu> {
  if (session.role === "owner")
    return { access: OWNER_MENU_ACCESS, memberType: null };
  const [{ permissions }, member] = await Promise.all([
    loadMemberAccess(prisma, session),
    new PrismaEmployeeDirectory(prisma).findByUserId(
      session.workspaceId,
      session.userId,
    ),
  ]);
  const memberType = member?.memberType ?? null;
  const grants = permissions.toGrants();
  if (memberType === "hrms") delete grants["projects.project"];
  return { access: { owner: false, grants }, memberType };
}
