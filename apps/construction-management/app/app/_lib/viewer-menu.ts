import { protectCompany } from "@repo/auth/construction/server";
import { cache } from "react";

import { NO_MENU_ACCESS, type MenuAccess } from "@/lib/menu-access";
import { loadMenuAccess, type ViewerMenu } from "@/src/composition/menu-access";

/** The signed-in Team Member's menu access, read once per request. */
export const viewerMenu = cache(async (): Promise<ViewerMenu> => {
  const { workspaceId, userId, role } = await protectCompany();
  if (workspaceId == null || role == null)
    return { access: NO_MENU_ACCESS, memberType: null };
  return loadMenuAccess({ workspaceId, userId, role });
});

/** What the viewer's Role opens (ADR CM-0059); every page checks again. */
export async function viewerMenuAccess(): Promise<MenuAccess> {
  return (await viewerMenu()).access;
}
