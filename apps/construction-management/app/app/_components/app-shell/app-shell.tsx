"use client";

import { useCompanySignOut } from "@repo/auth/construction/react";
import { LayoutGrid, LogOut, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import {
  SidebarPhoneBar,
  SidebarReopenTrigger,
  SidebarSearch,
  SidebarSectionLabel,
} from "@repo/ui/components/sidebar-chrome";
import { Button } from "@repo/ui/components/button";
import { PAGE_WATERMARK_HOST_CLASS } from "@repo/ui/components/page-watermark";
import { SidebarGlide } from "@repo/ui/components/sidebar-glide";
import { SkipLink } from "@repo/ui/components/skip-link";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  useSidebar,
} from "@repo/ui/components/sidebar";

import { NotificationBell } from "@/app/app/_components/notifications/notification-bell";
import { ReadyDownloadToast } from "@/app/app/_components/notifications/ready-download-toast";
import { isAppNavActive } from "@/lib/app-nav";
import { departmentMenuAt } from "@/lib/departments-nav";
import type { MenuAccess } from "@/lib/menu-access";
import { projectIdFromPath } from "@/lib/project-nav";

import { APP_NAV_ICONS } from "./app-nav-icons";
import { BrandMark } from "@/components/app-shell/brand-mark";
import { MastersNavMenu } from "./masters-nav-menu";
import { NAV_BUTTON_CLASS } from "./nav-button-class";
import { CheckInBar } from "./check-in-bar";
import { CompanyDeletionBanner } from "./company-deletion-banner";
import { DepartmentMenu } from "./department-menu";
import { DepartmentsNavMenu } from "./departments-nav-menu";
import { HOME_PATH, filterMainMenu, mainMenuAreas } from "./main-menu-areas";
import { MenuAccessProvider, useMenuAccess } from "./menu-access-context";
import { setMenuLayout, useMenuLayout } from "./menu-layout";
import { MenuTopBar } from "./menu-top-bar";
import { menuQuery, noMatchMessage } from "./menu-filter";
import { PlanBanner } from "./plan-banner";
import { ProjectNavMenu } from "./project-nav-menu";
import { SidebarAccountRow } from "./sidebar-account-row";
import { SidebarPlanCard } from "./sidebar-plan-card";
import { SwitchCompany } from "./switch-company";
import { WorkspaceNavMenu } from "./workspace-nav-menu";

/** The page's `<main>`, the same in the sidebar and the full-page menu layout. */
const MAIN_CLASS = `${PAGE_WATERMARK_HOST_CLASS} flex min-w-0 flex-1 flex-col outline-none`;

/**
 * Authenticated chrome (ADR-0049, ADR-0050): the ink sidebar carries it
 * all, with no top bar from `md` up: the User's account row with the
 * notification bell, the menu search, the Company Dashboard, Projects,
 * Departments, Workspace, Masters and Settings, then the plan card, My
 * Profile, Switch Company (ADR-0051) and Sign out. On a phone a slim bar
 * opens the sidebar sheet and keeps the bell in reach. Inside a Project the
 * areas give way to the Project's own menu (ADR CM-0020), and on a
 * department's page and screens to the department's own menu, with Back
 * to Main Menu first (ADR CM-0047). A User who picked the full-page menu
 * (ADR CM-0039) gets a top bar in the sidebar's ink and no sidebar,
 * outside a Project: the main menu is then a page.
 * Every menu shows only what the viewer's Role opens (ADR CM-0059):
 * `menuAccess` is what the server read for this page.
 * Every page has the viewer's own Check In or Check Out pinned above it
 * (ADR CM-0076).
 */
export function AppShell({
  children,
  menuAccess,
}: {
  children: ReactNode;
  menuAccess: MenuAccess;
}) {
  return (
    <MenuAccessProvider initial={menuAccess}>
      <ShellLayout>{children}</ShellLayout>
    </MenuAccessProvider>
  );
}

function ShellLayout({ children }: { children: ReactNode }) {
  const access = useMenuAccess();
  const pathname = usePathname() || "/app";
  const projectId = projectIdFromPath(pathname);
  const department =
    projectId == null ? departmentMenuAt(pathname, access) : undefined;
  const [query, setQuery] = useState("");
  // Picking a row clears the search, so a query typed on the Main menu
  // does not hide every module of the Project opened next, and the phone
  // sheet never reopens cut down (state adjusted in render).
  const [queryPathname, setQueryPathname] = useState(pathname);
  if (queryPathname !== pathname) {
    setQueryPathname(pathname);
    setQuery("");
  }

  const layout = useMenuLayout();
  const router = useRouter();

  // Inside a Project the sidebar stays: it is the Project's own menu.
  if (layout === "full" && projectId == null)
    return (
      // The provider is for Switch Company's row, a sidebar menu button.
      <SidebarProvider className="bg-background flex-col">
        <SkipLink />
        <MenuTopBar pathname={pathname} />
        <CheckInBar />
        <PlanBanner />
        <CompanyDeletionBanner />
        <main id="main-content" tabIndex={-1} className={MAIN_CLASS}>
          {children}
        </main>
        <ReadyDownloadToast />
      </SidebarProvider>
    );

  return (
    <SidebarProvider style={{ "--sidebar-width": "17.5rem" } as CSSProperties}>
      <SkipLink />
      <CloseMobileSidebarOnNavigate pathname={pathname} />
      <Sidebar
        variant="floating"
        collapsible="offcanvas"
        className="[&_[data-slot=sidebar-inner]]:ring-sidebar-border p-3 [&_[data-slot=sidebar-inner]]:rounded-2xl"
      >
        <SidebarHeader className="gap-3 px-3 pt-4 pb-2">
          <SidebarAccountRow />
          <div className="flex items-center gap-1.5">
            <div className="min-w-0 flex-1">
              <SidebarSearch
                aria-label="Search menu"
                placeholder="Search menu…"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                }}
              />
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="text-sidebar-foreground/65 hover:bg-sidebar-accent hover:text-sidebar-foreground size-10 shrink-0 rounded-full"
              aria-label="Show the menu on a full page"
              title="Full-page menu"
              onClick={() => {
                setMenuLayout("full");
                router.push(HOME_PATH);
              }}
            >
              <LayoutGrid aria-hidden="true" />
            </Button>
          </div>
        </SidebarHeader>
        <SidebarContent>
          <SidebarGlide>
            {projectId != null ? (
              <ProjectNavMenu
                projectId={projectId}
                pathname={pathname}
                query={query}
                buttonClassName={NAV_BUTTON_CLASS}
              />
            ) : department != null ? (
              <DepartmentMenu
                shown={department}
                pathname={pathname}
                query={query}
                buttonClassName={NAV_BUTTON_CLASS}
              />
            ) : (
              <MainMenu pathname={pathname} query={query} access={access} />
            )}
          </SidebarGlide>
        </SidebarContent>
        <SidebarFooter className="gap-2 px-3 pt-2 pb-3">
          <SidebarPlanCard />
          <FooterMenu pathname={pathname} />
        </SidebarFooter>
      </Sidebar>
      {/* min-w-0: a wide child (a table, a chart) scrolls inside
          itself instead of widening the page past the sidebar. */}
      {/* Room for SidebarReopenTrigger while the sidebar is collapsed (ADR-0050). */}
      <SidebarInset className="min-w-0 md:peer-data-[state=collapsed]:pl-12">
        {/* Below md only: from md up the sidebar carries the shell (ADR-0050). */}
        <SidebarReopenTrigger />
        <SidebarPhoneBar className="top-(--impersonation-bar)">
          <BrandMark className="size-7 rounded-lg" />
          <span className="min-w-0 truncate text-sm font-semibold">
            Construction Management
          </span>
          <div className="ml-auto flex shrink-0 items-center">
            <NotificationBell />
          </div>
        </SidebarPhoneBar>
        <CheckInBar />
        <PlanBanner />
        <CompanyDeletionBanner />
        {/* tabIndex -1: Skip to content can move focus here without adding a Tab stop. */}
        <main id="main-content" tabIndex={-1} className={MAIN_CLASS}>
          {children}
        </main>
        <ReadyDownloadToast />
      </SidebarInset>
    </SidebarProvider>
  );
}

/**
 * The foot of the sidebar, below the plan card: My Profile, Switch Company,
 * then Sign out. Your Subscription is the plan card's link. Outside the Main
 * navigation: the last two are actions, not pages.
 */
function FooterMenu({ pathname }: { pathname: string }) {
  const { signOut, fetchStatus } = useCompanySignOut();
  const profileHref = "/app/profile";
  const onProfile =
    pathname === profileHref || pathname.startsWith(`${profileHref}/`);
  return (
    <SidebarGlide className="flex-none">
      <SidebarMenu className="gap-1">
        <SidebarMenuItem>
          <SidebarMenuButton
            isActive={onProfile}
            tooltip="My Profile"
            aria-current={onProfile ? "page" : undefined}
            className={NAV_BUTTON_CLASS}
            render={<Link href={profileHref} />}
          >
            <UserRound />
            <span className="min-w-0 flex-1 truncate">My Profile</span>
          </SidebarMenuButton>
        </SidebarMenuItem>
        <SidebarMenuItem>
          <SwitchCompany rowClassName={NAV_BUTTON_CLASS} />
        </SidebarMenuItem>
        <SidebarMenuItem>
          <SidebarMenuButton
            tooltip="Sign out"
            className={NAV_BUTTON_CLASS}
            disabled={fetchStatus === "fetching"}
            onClick={() => {
              void signOut();
            }}
          >
            <LogOut />
            <span className="min-w-0 flex-1 truncate">Sign out</span>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    </SidebarGlide>
  );
}

/**
 * The Company Dashboard, Projects, Departments (ADR CM-0046), Workspace,
 * Masters and Settings (ADR CM-0034), each when the Role opens something
 * in it. Every row is one link: Departments, Workspace and Masters open
 * their page of cards and have no submenu (ADR CM-0060). The menu search
 * narrows it and lists the screens it finds under their area
 * (`menu-filter.ts`, `departments-menu.ts`).
 */
function MainMenu({
  pathname,
  query,
  access,
}: {
  pathname: string;
  query: string;
  access: MenuAccess;
}) {
  const areas = mainMenuAreas(access);
  const rows = filterMainMenu(areas, menuQuery(query));

  return (
    <SidebarGroup className="px-3 pt-2">
      <SidebarSectionLabel>Main menu</SidebarSectionLabel>
      <SidebarGroupContent>
        <nav aria-label="Main">
          {rows.length === 0 ? (
            <p className="text-sidebar-foreground/55 px-3 py-2 text-sm">
              {areas.length === 0
                ? "Your Role does not open any menu yet."
                : noMatchMessage(query)}
            </p>
          ) : (
            <SidebarMenu className="gap-1">
              {rows.map(({ area: { item }, match }) => {
                if (match != null) {
                  const area = {
                    pathname,
                    buttonClassName: NAV_BUTTON_CLASS,
                    groups: match.groups,
                    listEntries: match.forceOpen,
                  };
                  if (item.href === "/app/masters")
                    return <MastersNavMenu key={item.href} {...area} />;
                  if (item.href === "/app/departments")
                    return <DepartmentsNavMenu key={item.href} {...area} />;
                  return <WorkspaceNavMenu key={item.href} {...area} />;
                }
                const Icon = APP_NAV_ICONS[item.href];
                const active = isAppNavActive(pathname, item.href);
                return (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton
                      isActive={active}
                      tooltip={item.label}
                      aria-current={active ? "page" : undefined}
                      className={NAV_BUTTON_CLASS}
                      render={<Link href={item.href} />}
                    >
                      <Icon />
                      <span className="min-w-0 flex-1 truncate">
                        {item.label}
                      </span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          )}
        </nav>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}

/** On a phone the sidebar is a sheet; close it once a link has navigated. */
function CloseMobileSidebarOnNavigate({ pathname }: { pathname: string }) {
  const { setOpenMobile } = useSidebar();
  useEffect(() => {
    setOpenMobile(false);
  }, [pathname, setOpenMobile]);
  return null;
}
