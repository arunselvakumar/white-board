"use client";

import { MagnifyingGlassIcon } from "@phosphor-icons/react/ssr";
import { useActiveCompany } from "@repo/auth/construction/react";
import { ArrowRight, SearchIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Input } from "@repo/ui/components/input";
import { PageWatermark } from "@repo/ui/components/page-watermark";
import { EmptyState } from "@repo/ui/components/empty-state";

import type { AppHref } from "@/lib/page-href";

import { APP_NAV_ICONS } from "./app-nav-icons";
import type { AreaNavGroup } from "./area-nav-menu";
import {
  HOME_LABEL,
  filterMainMenu,
  mainMenuAreas,
  type MainMenuArea,
} from "./main-menu-areas";
import { useMenuAccess } from "./menu-access-context";
import { MENU_FOCUS_RING, MenuIconChip } from "./menu-card";
import { menuQuery, noMatchMessage } from "./menu-filter";
import { readMenuLayout, useMenuLayout } from "./menu-layout";

/**
 * Home (ADR CM-0039): the main menu on one page, in the full-page menu
 * layout only. In the sidebar layout the menu is already beside the page,
 * so Home shows nothing and opens `sidebarHome`: the User never sees the
 * menu twice.
 */
export function HomeMenu({ sidebarHome }: { sidebarHome: AppHref }) {
  const layout = useMenuLayout();
  const router = useRouter();
  useEffect(() => {
    // The stored choice, not `layout`: while the page hydrates the hook
    // says `sidebar` for everyone, and a User who picked the full page
    // must stay here.
    if (readMenuLayout() === "sidebar") router.replace(sidebarHome);
  }, [layout, router, sidebarHome]);

  if (layout === "sidebar") return null;
  return <MainMenuPage />;
}

/**
 * The one-page areas (Dashboard, Projects, Settings) are cards;
 * Departments, Workspace and Masters are blocks with their groups and one
 * tile per entry (Departments: one per department, ADR CM-0046). It renders the sidebar's list (`mainMenuAreas`) under the
 * sidebar's search rule, so the two never differ. Every tile is a link to
 * its page.
 */
function MainMenuPage() {
  const access = useMenuAccess();
  const { company } = useActiveCompany();
  const [query, setQuery] = useState("");
  const all = mainMenuAreas(access);
  const rows = filterMainMenu(all, menuQuery(query));
  const pages = rows.filter((row) => row.match == null);
  const areas = rows.filter((row) => row.match != null);

  return (
    <div className="w-full p-6">
      <div className="mx-auto w-full max-w-6xl space-y-8">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="relative min-w-0 space-y-1">
            <PageWatermark text={HOME_LABEL} />
            <h1 className="text-3xl font-semibold tracking-tight">
              {HOME_LABEL}
            </h1>
            <p className="text-muted-foreground text-sm">
              {company == null
                ? "Everything in your Company, on one page."
                : `Everything in ${company.name}, on one page.`}
            </p>
          </div>
          <div className="relative w-full sm:w-80">
            <SearchIcon
              aria-hidden="true"
              className="text-muted-foreground pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2"
            />
            <Input
              type="search"
              aria-label="Search menu"
              placeholder="Search menu…"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
              }}
              className="h-11 rounded-full pl-10 [&::-webkit-search-cancel-button]:appearance-none"
            />
          </div>
        </header>

        <nav aria-label="Main" className="space-y-8">
          {rows.length === 0 && (
            <EmptyState
              icon={MagnifyingGlassIcon}
              tone="neutral"
              size="md"
              title={
                all.length === 0
                  ? "Your Role does not open any menu yet."
                  : noMatchMessage(query)
              }
            />
          )}
          {pages.length > 0 && (
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {pages.map(({ area }) => (
                <li key={area.item.href} className="flex">
                  <PageCard area={area} />
                </li>
              ))}
            </ul>
          )}
          {areas.map(({ area, match }) => (
            <AreaBlock
              key={area.item.href}
              area={area}
              groups={match?.groups ?? []}
            />
          ))}
        </nav>
      </div>
    </div>
  );
}

/** An area that is one page: its icon, name and what it holds. */
function PageCard({ area }: { area: MainMenuArea }) {
  return (
    <Link
      href={area.href}
      className={`group bg-card hover:border-primary/50 flex w-full items-start gap-4 rounded-2xl border p-5 transition-colors ${MENU_FOCUS_RING}`}
    >
      <MenuIconChip icon={APP_NAV_ICONS[area.item.href]} size="lg" />
      <span className="min-w-0 flex-1 space-y-1">
        <span className="block text-base font-semibold">{area.item.label}</span>
        <span className="text-muted-foreground line-clamp-2 text-sm">
          {area.item.description}
        </span>
      </span>
    </Link>
  );
}

/**
 * An area with a submenu: its name (a link to the area's own page) and,
 * side by side, its groups, each a labelled run of tiles.
 */
function AreaBlock({
  area,
  groups,
}: {
  area: MainMenuArea;
  groups: readonly AreaNavGroup[];
}) {
  const Icon = APP_NAV_ICONS[area.item.href];
  const headingId = `home-area-${slug(area.item.label)}`;
  return (
    <section
      aria-labelledby={headingId}
      className="bg-card rounded-2xl border p-5 sm:p-6"
    >
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="bg-primary text-primary-foreground flex size-9 shrink-0 items-center justify-center rounded-xl [&>svg]:size-[18px]"
        >
          <Icon />
        </span>
        <h2 id={headingId} className="min-w-0 text-lg font-semibold">
          <Link
            href={area.href}
            className={`group hover:text-primary inline-flex items-center gap-1.5 rounded-md ${MENU_FOCUS_RING}`}
          >
            {area.item.label}
            <ArrowRight
              aria-hidden="true"
              className="size-4 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
            />
          </Link>
        </h2>
      </div>
      <div className="mt-5 flex flex-wrap gap-x-10 gap-y-6">
        {groups.map((group) => {
          const groupId = `${headingId}-${slug(group.label ?? "all")}`;
          return (
            <div key={group.label ?? "all"} className="min-w-0 max-sm:w-full">
              {group.label != null && (
                <h3
                  id={groupId}
                  className="text-muted-foreground mb-3 text-[11px] font-semibold tracking-[0.12em] uppercase"
                >
                  {group.label}
                </h3>
              )}
              <ul
                aria-labelledby={group.label == null ? headingId : groupId}
                className="grid grid-cols-3 gap-x-1 gap-y-4 sm:flex sm:flex-wrap"
              >
                {group.sections.map((section) => (
                  <li key={section.href} className="sm:w-24">
                    <Link
                      href={section.href}
                      className={`group flex flex-col items-center gap-2 rounded-xl px-1 py-1.5 text-center ${MENU_FOCUS_RING}`}
                    >
                      <MenuIconChip icon={section.icon} size="md" />
                      <span className="text-foreground/85 group-hover:text-foreground line-clamp-2 text-[13px] leading-tight font-medium">
                        {section.label}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function slug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-");
}
