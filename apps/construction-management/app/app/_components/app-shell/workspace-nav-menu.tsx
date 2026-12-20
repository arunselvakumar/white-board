"use client";

import { activeWorkspaceHref } from "@/lib/workspace-nav";

import { AreaNavMenu, type AreaNavGroup } from "./area-nav-menu";

/**
 * Workspace in the sidebar: the area link plus its modules. `groups` and
 * `forceOpen` narrow it to what the menu search matches.
 */
export function WorkspaceNavMenu({
  pathname,
  buttonClassName,
  groups,
  forceOpen,
}: {
  pathname: string;
  buttonClassName: string;
  groups: readonly AreaNavGroup[];
  forceOpen?: boolean;
}) {
  return (
    <AreaNavMenu
      href="/app/workspace"
      label="Workspace"
      groups={groups}
      currentHref={activeWorkspaceHref(pathname)}
      pathname={pathname}
      buttonClassName={buttonClassName}
      forceOpen={forceOpen}
    />
  );
}
