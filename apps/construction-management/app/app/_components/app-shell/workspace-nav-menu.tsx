"use client";

import { activeWorkspaceHref } from "@/lib/workspace-nav";

import { AreaNavMenu, type AreaNavGroup } from "./area-nav-menu";

/**
 * Workspace in the sidebar: one row to the Workspace page of cards (ADR
 * CM-0060), lit on each of its modules. While the menu search has a query
 * (`listEntries`), the modules it matched (`groups`) are listed under it.
 */
export function WorkspaceNavMenu({
  pathname,
  buttonClassName,
  groups,
  listEntries,
}: {
  pathname: string;
  buttonClassName: string;
  groups: readonly AreaNavGroup[];
  listEntries?: boolean;
}) {
  return (
    <AreaNavMenu
      href="/app/workspace"
      label="Workspace"
      groups={groups}
      currentHref={activeWorkspaceHref(pathname)}
      pathname={pathname}
      buttonClassName={buttonClassName}
      listEntries={listEntries}
    />
  );
}
