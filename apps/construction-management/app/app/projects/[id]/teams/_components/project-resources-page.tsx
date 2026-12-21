"use client";

import { useSuspenseQuery } from "@tanstack/react-query";
import { ListChecks, Pencil } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@repo/ui/components/alert";
import { Badge } from "@repo/ui/components/badge";
import { Button, buttonVariants } from "@repo/ui/components/button";
import { EmptyState } from "@repo/ui/components/empty-state";

import { projectPath } from "@/app/app/projects/_components/projects-home";
import {
  projectResourcesQuery,
  type ProjectResources,
  type ResourceSection,
} from "@/src/queries/project-resources";

import { EMPLOYEE_SECTIONS } from "./employee-sections";
import { EmployeesSection } from "./employees-section";
import { ResourcePickerDialog } from "./resource-picker-dialog";
import {
  RESOURCE_SECTIONS,
  type ResourceSectionInfo,
} from "./resource-sections";
import { TeamRow } from "./team-row";
import type { AppHref } from "@/lib/page-href";

type Line = ProjectResources["contractors"][number];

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
        Choose the Site Engineers, Employees, Contractors, Suppliers and Vendors
        on this Project. You can change them any time from Teams.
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
  const headingId = `resources-${section.key}`;
  return (
    <section
      aria-labelledby={headingId}
      className="bg-card w-full space-y-4 rounded-xl border p-4 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h2 id={headingId} className="font-semibold">
            {section.title}{" "}
            <span className="text-muted-foreground font-normal">
              {lines.length}
            </span>
          </h2>
          <p className="text-muted-foreground text-sm">{section.description}</p>
        </div>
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
      ) : (
        <ul
          aria-label={section.title}
          className="bg-card divide-y overflow-hidden rounded-lg border"
        >
          {lines.map((line) => (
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

/**
 * A Project's Teams: who works on it. Its Site Engineers come first, then
 * its other Employees (ADR CM-0038, CM-0055 §5, CM-0063), then Contractors,
 * Suppliers and Vendors, each edited in its own dialog and saved on its
 * own (ADR CM-0062 §1 took the Team Members section away). Opened with `?step=resources` right after Add
 * Project, as the wizard's second step; the Project is saved by then, so
 * every section works there too.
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
  const assignedAny =
    data.employees.total > 0 ||
    data.contractors.length > 0 ||
    data.suppliers.length > 0 ||
    data.vendors.length > 0;
  return (
    <div className="w-full max-w-5xl space-y-6 p-6">
      {wizard && <StepBanner projectId={projectId} assignedAny={assignedAny} />}
      <div className="grid w-full gap-6 lg:grid-cols-2">
        {EMPLOYEE_SECTIONS.map((section) => (
          <EmployeesSection
            key={section.key}
            projectId={projectId}
            section={section}
            total={
              section.key === "site_engineers"
                ? data.siteEngineers.total
                : data.employees.total - data.siteEngineers.total
            }
            today={data.today}
            canEdit={canEdit}
            canPickEmployees={canReadEmployees}
            canOpenEmployees={canReadEmployees}
            canTransfer={canTransfer}
          />
        ))}
        {RESOURCE_SECTIONS.map((section) => (
          <ResourceCard
            key={section.key}
            projectId={projectId}
            section={section}
            lines={data[section.key]}
            canEdit={canEdit}
            canOpen={canOpenSections[section.key] ?? false}
            canAdd={canAddToSections[section.key] ?? false}
          />
        ))}
      </div>
    </div>
  );
}
