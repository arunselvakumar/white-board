"use client";

import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { SidebarSectionLabel } from "@repo/ui/components/sidebar-chrome";
import {
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
} from "@repo/ui/components/sidebar";

import { isAppNavActive, type AppNavHref } from "@/lib/app-nav";

import { APP_NAV_ICONS } from "./app-nav-icons";
import { SUBMENU_BUTTON_CLASS, SUBMENU_CLASS } from "./submenu-row";
import type { AppHref } from "@/lib/page-href";

export type AreaNavGroup = {
  /** Shown above the group; an area with one group can leave it out. */
  label?: string;
  sections: readonly { href: AppHref; label: string; icon: LucideIcon }[];
};

/**
 * A top-level area in the main menu (Masters, Workspace, Departments): one
 * row that opens the area's page of cards, where its screens are picked
 * (ADR CM-0060). It has no arrow and no submenu: the cards were the same
 * list twice. The row stays lit on every page of the area, which is one
 * under its link or one a screen of it owns (`currentHref`): every Staff,
 * HRMS and Marketing screen belongs to its department's row under
 * Departments (ADR CM-0046).
 *
 * The menu search still finds an area's screens (`menu-filter.ts`): while
 * it has a query (`listEntries`), the matching ones are listed under the
 * row, grouped, so they can be opened from the sidebar.
 */
export function AreaNavMenu({
  href,
  label,
  groups,
  currentHref,
  pathname,
  buttonClassName,
  listEntries = false,
}: {
  href: AppNavHref;
  label: string;
  /** The screens the menu search matched; listed only while it has a query. */
  groups: readonly AreaNavGroup[];
  /** The screen of the area the page belongs to, if any. */
  currentHref: string | undefined;
  pathname: string;
  buttonClassName: string;
  /** The menu search has a query: list `groups` under the row. */
  listEntries?: boolean;
}) {
  const inArea = isAppNavActive(pathname, href) || currentHref != null;
  const Icon = APP_NAV_ICONS[href];
  // The area's own page, unless a screen of it is that page too.
  const onIndex = pathname === href && currentHref == null;
  // A listed screen carries the highlight while it is the page.
  const currentListed =
    listEntries &&
    currentHref != null &&
    groups.some((group) =>
      group.sections.some((section) => section.href === currentHref),
    );

  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        isActive={inArea && !currentListed}
        tooltip={label}
        aria-current={onIndex ? "page" : undefined}
        className={buttonClassName}
        render={<Link href={href} />}
      >
        <Icon />
        <span className="min-w-0 flex-1 truncate">{label}</span>
      </SidebarMenuButton>
      {listEntries && (
        <SidebarMenuSub aria-label={label} className={SUBMENU_CLASS}>
          {groups.map((group) => (
            <li key={group.label ?? label} className="mt-3 first:mt-0">
              {group.label != null && (
                <SidebarSectionLabel
                  id={groupLabelId(label, group.label)}
                  className="h-7 px-2.5"
                >
                  {group.label}
                </SidebarSectionLabel>
              )}
              <ul
                aria-labelledby={
                  group.label == null
                    ? undefined
                    : groupLabelId(label, group.label)
                }
                className="flex flex-col gap-1"
              >
                {group.sections.map((section) => {
                  const active = currentHref === section.href;
                  return (
                    <SidebarMenuSubItem key={section.href}>
                      <SidebarMenuSubButton
                        isActive={active}
                        aria-current={active ? "page" : undefined}
                        className={SUBMENU_BUTTON_CLASS}
                        render={<Link href={section.href} />}
                      >
                        <section.icon />
                        <span className="min-w-0 flex-1 truncate">
                          {section.label}
                        </span>
                      </SidebarMenuSubButton>
                    </SidebarMenuSubItem>
                  );
                })}
              </ul>
            </li>
          ))}
        </SidebarMenuSub>
      )}
    </SidebarMenuItem>
  );
}

function slug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-");
}

function groupLabelId(area: string, group: string): string {
  return `${slug(area)}-group-${slug(group)}`;
}
