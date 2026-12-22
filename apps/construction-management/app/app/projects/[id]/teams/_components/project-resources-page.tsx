"use client";

import { useSuspenseQuery } from "@tanstack/react-query";
import {
  Hammer,
  ListChecks,
  Pencil,
  Search,
  Store,
  Truck,
  UsersRound,
} from "lucide-react";
import { MagnifyingGlassIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { parseAsString, parseAsStringLiteral, useQueryState } from "nuqs";
import { Suspense, useEffect, useRef, useState } from "react";
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@repo/ui/components/alert";
import { Badge } from "@repo/ui/components/badge";
import { Button, buttonVariants } from "@repo/ui/components/button";
import { EmptyState } from "@repo/ui/components/empty-state";
import { FilterTabs } from "@repo/ui/components/filter-tabs";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@repo/ui/components/input-group";
import {
  Tabs,
  TabsContent,
  TabsCount,
  TabsList,
  TabsTrigger,
} from "@repo/ui/components/tabs";

import { projectPath } from "@/app/app/projects/_components/projects-home";
import {
  ALL_ROLES,
  projectResourcesQuery,
  type ProjectResources,
  type ResourceSection,
} from "@/src/queries/project-resources";

import { EmployeesSection } from "./employees-section";
import { ResourcePickerDialog } from "./resource-picker-dialog";
import {
  RESOURCE_SECTIONS,
  type ResourceSectionInfo,
} from "./resource-sections";
import { EmployeeRowsSkeleton } from "./resources-skeletons";
import { TeamRow } from "./team-row";
import { pickRoleTab, roleTabs, TEAM_TABS, type TeamTab } from "./team-tabs";
import type { AppHref } from "@/lib/page-href";

type Line = ProjectResources["contractors"][number];

const SECTION_ICONS: Record<ResourceSection, typeof Hammer> = {
  contractors: Hammer,
  suppliers: Truck,
  vendors: Store,
};

function StepBanner({
  projectId,
  assignedAny,
}: {
  projectId: string;
  assignedAny: boolean;
}) {
  return (
    <Alert>
      <ListChecks aria-hidden="true" />
      <AlertTitle>Step 2 of 2 · Teams</AlertTitle>
      <AlertDescription>
        Choose the Employees, Contractors, Suppliers and Vendors on this
        Project. You can change them any time from Teams.
      </AlertDescription>
      <AlertAction className="static col-span-full mt-2 sm:absolute sm:top-2.5 sm:right-3 sm:mt-0">
        <Link
          href={projectPath(projectId)}
          className={buttonVariants({
            variant: assignedAny ? "default" : "outline",
            size: "sm",
          })}
        >
          {assignedAny ? "Done" : "Skip"}
        </Link>
      </AlertAction>
    </Alert>
  );
}

function ResourceLine({ line, href }: { line: Line; href: AppHref | null }) {
  return (
    <TeamRow
      name={line.name}
      href={href}
      detail={line.detail}
      badges={line.isActive ? null : <Badge variant="outline">Inactive</Badge>}
    />
  );
}

function ResourceCard({
  projectId,
  section,
  lines,
  canEdit,
  canOpen,
  canAdd,
}: {
  projectId: string;
  section: ResourceSectionInfo;
  lines: readonly Line[];
  canEdit: boolean;
  /** The viewer may read the menu the section's pages belong to. */
  canOpen: boolean;
  /** The viewer may add a new one in that menu. */
  canAdd: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [search, setSearch] = useState("");
  const wanted = search.trim().toLowerCase();
  const shown = lines.filter((line) =>
    `${line.name} ${line.detail ?? ""}`.toLowerCase().includes(wanted),
  );
  return (
    <section
      aria-label={section.title}
      className="bg-card w-full space-y-4 rounded-xl border p-4 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="text-muted-foreground min-w-0 flex-1 basis-64 text-sm">
          {section.description}
        </p>
        {canEdit && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label={`Edit ${section.title}`}
            onClick={() => {
              setEditing(true);
            }}
          >
            <Pencil aria-hidden="true" />
            Edit
          </Button>
        )}
      </div>
      {lines.length > 0 && (
        <InputGroup className="sm:max-w-sm">
          <InputGroupAddon>
            <Search aria-hidden="true" />
          </InputGroupAddon>
          <InputGroupInput
            type="search"
            aria-label={`Search ${section.title} on this Project`}
            placeholder={section.searchPlaceholder}
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
            }}
          />
        </InputGroup>
      )}
      {lines.length === 0 ? (
        <EmptyState
          className="bg-card border"
          icon={section.icon}
          tone={section.tone}
          size="md"
          title={`No ${section.title} on this Project`}
          description={
            canEdit
              ? canAdd
                ? `Choose them with Edit, or add a new ${section.singular} in ${section.area}.`
                : "Choose them with Edit."
              : `Nobody has put ${section.title} on this Project yet.`
          }
          actions={
            canEdit && canAdd ? (
              <Link
                href={section.addPath}
                className={buttonVariants({ variant: "outline" })}
              >
                Add a {section.singular}
              </Link>
            ) : null
          }
        />
      ) : shown.length === 0 ? (
        <EmptyState
          className="bg-card border"
          icon={MagnifyingGlassIcon}
          tone="neutral"
          size="md"
          title={`No ${section.title} match “${search.trim()}”`}
          description={`${section.searchPlaceholder}.`}
        />
      ) : (
        <ul
          aria-label={section.title}
          className="bg-card divide-y overflow-hidden rounded-lg border"
        >
          {shown.map((line) => (
            <ResourceLine
              key={line.id}
              line={line}
              href={canOpen ? section.pagePath(line.id) : null}
            />
          ))}
        </ul>
      )}
      {canEdit && (
        <ResourcePickerDialog
          projectId={projectId}
          section={section}
          assigned={lines}
          canAdd={canAdd}
          open={editing}
          onOpenChange={setEditing}
        />
      )}
    </section>
  );
}

/** What the viewer may do beyond reading, from the Permission Matrix. */
export type ResourcesAccess = {
  /** Project menu Update: change every section. */
  canEdit: boolean;
  /** Employees Read: the Add Employees picker and the Employee pages. */
  canReadEmployees?: boolean;
  /**
   * Read on the menu of each section's pages (Contractors, Suppliers,
   * Vendors): their rows open those pages.
   */
  canOpenSections?: Partial<Record<ResourceSection, boolean>>;
  /** Create on the same menus: the empty states offer to add a new one. */
  canAddToSections?: Partial<Record<ResourceSection, boolean>>;
  /** Transfer on the Project's Employees (`labour.labour`). */
  canTransfer?: boolean;
};

/** The Employees tab: a tab for each Role, then the picked one's list. */
function EmployeesPanel({
  projectId,
  data,
  canEdit,
  canReadEmployees,
  canTransfer,
}: {
  projectId: string;
  data: ProjectResources;
  canEdit: boolean;
  canReadEmployees: boolean;
  canTransfer: boolean;
}) {
  const [role, setRole] = useQueryState("role", parseAsString);
  const tabs = roleTabs(data.employees);
  const tab = pickRoleTab(tabs, role);
  const tabRow = useRef<HTMLDivElement>(null);
  // On a phone the row scrolls sideways, and the address may open a tab
  // beyond its edge.
  useEffect(() => {
    tabRow.current
      ?.querySelector('[role="tab"][aria-selected="true"]')
      ?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [tab.key]);
  return (
    <div ref={tabRow} className="space-y-4">
      <FilterTabs
        aria-label="Employees by Role"
        listClassName="sm:flex-wrap"
        items={tabs.map(({ key, label, total }) => ({
          value: key,
          label,
          count: total,
        }))}
        value={tab.key}
        onValueChange={(next) => {
          void setRole(next === ALL_ROLES ? null : next);
        }}
      />
      <Suspense
        key={tab.key}
        fallback={<EmployeeRowsSkeleton label={tab.title} />}
      >
        <EmployeesSection
          projectId={projectId}
          tab={tab}
          today={data.today}
          canEdit={canEdit}
          canPickEmployees={canReadEmployees}
          canOpenEmployees={canReadEmployees}
          canTransfer={canTransfer}
        />
      </Suspense>
    </div>
  );
}

/**
 * A Project's Teams: who works on it, in tabs kept in the address (ADR
 * CM-0067). Employees has a tab for each Role the Company put under Project
 * and Execution (`?role=`); Contractors, Suppliers and Vendors (`?tab=`) are
 * each edited in their own dialog and saved on their own. Opened with
 * `?step=teams` right after Add Project, as the wizard's second step; the
 * Project is saved by then, so every tab works there too.
 */
export function ProjectResourcesPage({
  projectId,
  canEdit,
  canReadEmployees = false,
  canOpenSections = {},
  canAddToSections = {},
  canTransfer = false,
  wizard = false,
}: ResourcesAccess & {
  projectId: string;
  /** Add Project's step 2 of 2: a banner with Skip / Done. */
  wizard?: boolean;
}) {
  const { data } = useSuspenseQuery(projectResourcesQuery(projectId));
  const [tab, setTab] = useQueryState(
    "tab",
    parseAsStringLiteral(TEAM_TABS).withDefault("employees"),
  );
  const assignedAny =
    data.employees.total > 0 ||
    data.contractors.length > 0 ||
    data.suppliers.length > 0 ||
    data.vendors.length > 0;
  return (
    <div className="w-full max-w-5xl space-y-6 p-6">
      {wizard && <StepBanner projectId={projectId} assignedAny={assignedAny} />}
      <Tabs
        value={tab}
        onValueChange={(next: TeamTab) => {
          void setTab(next === "employees" ? null : next);
        }}
        className="min-w-0"
      >
        <TabsList aria-label="Teams">
          <TabsTrigger value="employees">
            <UsersRound aria-hidden="true" />
            Employees
            <TabsCount>{data.employees.total}</TabsCount>
          </TabsTrigger>
          {RESOURCE_SECTIONS.map((section) => {
            const Icon = SECTION_ICONS[section.key];
            return (
              <TabsTrigger key={section.key} value={section.key}>
                <Icon aria-hidden="true" />
                {section.title}
                <TabsCount>{data[section.key].length}</TabsCount>
              </TabsTrigger>
            );
          })}
        </TabsList>
        <TabsContent value="employees" className="min-w-0 pt-2">
          <EmployeesPanel
            projectId={projectId}
            data={data}
            canEdit={canEdit}
            canReadEmployees={canReadEmployees}
            canTransfer={canTransfer}
          />
        </TabsContent>
        {RESOURCE_SECTIONS.map((section) => (
          <TabsContent
            key={section.key}
            value={section.key}
            className="min-w-0 pt-2"
          >
            <ResourceCard
              projectId={projectId}
              section={section}
              lines={data[section.key]}
              canEdit={canEdit}
              canOpen={canOpenSections[section.key] ?? false}
              canAdd={canAddToSections[section.key] ?? false}
            />
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}
