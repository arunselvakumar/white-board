import { APP_NAV, type AppNavItem } from "@/lib/app-nav";
import { MANAGE_DEPARTMENTS, visibleDepartments } from "@/lib/departments-nav";
import { MASTERS_GROUPS } from "@/lib/masters-nav";
import {
  openedGroups,
  opens,
  read,
  type MenuAccess,
  type MenuNeed,
} from "@/lib/menu-access";
import type { AppHref } from "@/lib/page-href";
import { WORKSPACE_GROUPS } from "@/lib/workspace-nav";

import type { AreaNavGroup } from "./area-nav-menu";
import { departmentsMenuGroups, filterDepartments } from "./departments-menu";
import { filterMenuArea, labelMatches, type AreaMatch } from "./menu-filter";

/** Home (ADR CM-0039): the main menu on one page. */
export const HOME_PATH = "/app";
export const HOME_LABEL = "Main menu";

/** What the areas that are one page need; the others show with an entry. */
const DASHBOARD_NEED: MenuNeed = read("reporting.project_dashboard");
const PROJECTS_NEED: MenuNeed = read("projects.project");
/** Without Project View the Feed would have nothing to list (ADR CM-0080 §2). */
const FEED_NEED: MenuNeed = { all: [read("reporting.feed"), PROJECTS_NEED] };
const SETTINGS_NEED: MenuNeed = read("organization.settings");

export type MainMenuArea = {
  item: AppNavItem;
  /** Where the area's own link goes. */
  href: AppHref;
  /** The first screen in it the viewer may open. */
  first: AppHref;
  /**
   * The area's screens, on its page of cards and in the menu search's
   * results; undefined for an area that is one page.
   */
  groups?: readonly AreaNavGroup[];
  /**
   * The area's own search rule, when the shared one (`menu-filter.ts`)
   * does not fit: Departments also finds the screens on its departments'
   * pages, which `groups` does not list.
   */
  filter?: (query: string) => AreaMatch<AreaNavGroup> | null;
};

/**
 * The main menu the viewer may see, in order: the one list behind the
 * sidebar's main menu, Home (ADR CM-0039) and where a User lands. An entry
 * the Role does not open is left out, and so is an area with none left (ADR
 * CM-0059).
 */
export function mainMenuAreas(access: MenuAccess): MainMenuArea[] {
  const page = (item: AppNavItem, need: MenuNeed): MainMenuArea[] =>
    opens(access, need) ? [{ item, href: item.href, first: item.href }] : [];
  const area = (
    item: AppNavItem,
    all: typeof WORKSPACE_GROUPS | typeof MASTERS_GROUPS,
  ): MainMenuArea[] => {
    const groups = openedGroups(access, all);
    const first = groups[0]?.sections[0]?.href;
    return first == null ? [] : [{ item, href: item.href, first, groups }];
  };

  return APP_NAV.flatMap((item): MainMenuArea[] => {
    switch (item.href) {
      case "/app/feed":
        return page(item, FEED_NEED);
      case "/app/dashboard":
        return page(item, DASHBOARD_NEED);
      case "/app/projects":
        return page(item, PROJECTS_NEED);
      case "/app/departments": {
        const departments = visibleDepartments(access);
        const canManage = opens(access, MANAGE_DEPARTMENTS.needs);
        const first =
          departments[0]?.groups[0]?.sections[0]?.href ??
          (canManage ? MANAGE_DEPARTMENTS.href : undefined);
        if (first == null) return [];
        return [
          {
            item,
            href: item.href,
            first,
            groups: departmentsMenuGroups(departments, canManage),
            filter: (query) => filterDepartments(departments, query, canManage),
          },
        ];
      }
      case "/app/workspace":
        return area(item, WORKSPACE_GROUPS);
      case "/app/masters":
        return area(item, MASTERS_GROUPS);
      case "/app/settings":
        return page(item, SETTINGS_NEED);
    }
  });
}

export type MainMenuRow = {
  area: MainMenuArea;
  /** An area's groups under the menu search; null for a one-page area. */
  match: AreaMatch<AreaNavGroup> | null;
};

/** The areas left under the (normalised) menu search (`menu-filter.ts`). */
export function filterMainMenu(
  areas: readonly MainMenuArea[],
  query: string,
): MainMenuRow[] {
  return areas.flatMap((area): MainMenuRow[] => {
    if (area.filter != null) {
      const match = area.filter(query);
      return match == null ? [] : [{ area, match }];
    }
    if (area.groups == null)
      return labelMatches(area.item.label, query)
        ? [{ area, match: null }]
        : [];
    const match = filterMenuArea(area.item.label, area.groups, query);
    return match == null ? [] : [{ area, match }];
  });
}
