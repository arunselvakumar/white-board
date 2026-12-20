"use client";

import { useQuery } from "@tanstack/react-query";
import { createContext, use, type ReactNode } from "react";

import { NO_MENU_ACCESS, type MenuAccess } from "@/lib/menu-access";
import { menuAccessQuery } from "@/src/queries/menu-access";

const MenuAccessContext = createContext<MenuAccess>(NO_MENU_ACCESS);

/**
 * What the viewer's Role opens, for every menu under it (ADR CM-0059). It
 * starts from what the server read for the page and is read again when the
 * User comes back to the tab or a page answers "no access", so a Role the
 * Owner changed reaches the menus without a reload. A read that fails keeps
 * the last answer.
 */
export function MenuAccessProvider({
  initial,
  children,
}: {
  initial: MenuAccess;
  children: ReactNode;
}) {
  const { data } = useQuery({
    ...menuAccessQuery,
    initialData: initial,
    refetchOnWindowFocus: true,
  });
  return <MenuAccessContext value={data}>{children}</MenuAccessContext>;
}

/** The viewer's menu access; nothing outside the provider. */
export function useMenuAccess(): MenuAccess {
  return use(MenuAccessContext);
}
