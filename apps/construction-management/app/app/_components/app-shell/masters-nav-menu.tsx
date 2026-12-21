"use client";

import { activeMastersSection } from "@/lib/masters-nav";

import { AreaNavMenu, type AreaNavGroup } from "./area-nav-menu";

/**
 * Masters in the sidebar: one row to the Masters page of cards (ADR
 * CM-0060), lit on every master. While the menu search has a query
 * (`listEntries`), the masters it matched (`groups`) are listed under it.
 */
export function MastersNavMenu({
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
      href="/app/masters"
      label="Masters"
      groups={groups}
      currentHref={activeMastersSection(pathname)?.href}
      pathname={pathname}
      buttonClassName={buttonClassName}
      listEntries={listEntries}
    />
  );
}
