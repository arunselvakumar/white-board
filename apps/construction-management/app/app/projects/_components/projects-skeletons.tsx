"use client";

import { Pencil, Plus } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@repo/ui/components/button";
import { Skeleton } from "@repo/ui/components/skeleton";
import {
  FormSkeleton,
  MetricGridSkeleton,
  SkeletonGroup,
  SkeletonText,
} from "@repo/ui/components/skeleton-kit";

import { PageHeader } from "@/app/app/_components/app-shell/page-header";
import { pageHref } from "@/lib/page-href";

import { KINDS } from "./project-amenities";

const PROJECTS_PATH = "/app/projects";

/*
 * Projects while they load (ADR-0047): the Projects home, the project
 * shell's header, Hide / show modules, Amenities. What is known without
 * fetching renders for real.
 */

/**
 * The Projects home's folders (ADR CM-0026 §3), by the width of their
 * section: one column, then two, three and four. The section is the
 * `@container`.
 */
export const PROJECT_FOLDER_GRID =
  "grid grid-cols-1 gap-x-4 gap-y-5 @xl:grid-cols-2 @4xl:grid-cols-3 @6xl:grid-cols-4";

const PROJECT_STATS = ["All Projects", "Ongoing", "On hold", "Completed"];
const WIDTHS = ["58%", "44%", "66%", "50%", "62%"];

function ProgressBarSkeleton() {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <Skeleton className="h-1.5 w-full max-w-40 min-w-16 rounded-full" />
      <SkeletonText size="xs" width="2rem" />
    </div>
  );
}

/** The Projects home: its real header, the four totals and the list. */
export function ProjectsHomeSkeleton() {
  return (
    <div className="w-full p-4 sm:p-6">
      <div className="w-full max-w-7xl space-y-6">
        <PageHeader
          title="Projects"
          meta="Every site your Company builds: labour, attendance and payments are kept per Project."
          actions={
            <Link href="/app/projects/new" className={buttonVariants()}>
              <Plus aria-hidden="true" />
              New Project
            </Link>
          }
        />
        <SkeletonGroup label="Loading Projects" className="space-y-6">
          <div className="@container">
            <MetricGridSkeleton
              labels={PROJECT_STATS}
              className="grid grid-cols-2 gap-3 sm:gap-4 @4xl:grid-cols-4"
            />
          </div>
          <section className="bg-card @container rounded-2xl border shadow-xs">
            <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-5 pt-4 pb-3">
              <h2 className="text-base tracking-tight">Your Projects</h2>
              <div className="flex h-10 max-w-full items-center gap-4 overflow-hidden">
                {[56, 96, 112, 96, 112].map((width, index) => (
                  <Skeleton
                    key={index}
                    className="h-4 shrink-0 rounded-md"
                    style={{ width }}
                  />
                ))}
              </div>
            </header>
            <div className="space-y-4 px-5 pt-2 pb-5">
              <div className="flex items-center gap-2">
                <Skeleton className="size-7 rounded-lg" />
                <SkeletonText width="10rem" />
              </div>
              <ul className={PROJECT_FOLDER_GRID}>
                {WIDTHS.slice(0, 4).map((width, index) => (
                  <li key={index} className="relative pt-7">
                    <Skeleton className="absolute top-0 left-0 h-6 w-2/5 rounded-t-xl" />
                    <Skeleton className="absolute inset-x-0 top-3 bottom-0 rounded-2xl" />
                    <div className="bg-card relative flex min-h-44 flex-col gap-3 rounded-2xl border p-4 pr-14">
                      <div className="flex min-w-0 items-start gap-3">
                        <Skeleton className="size-9 shrink-0 rounded-xl" />
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <SkeletonText size="base" width={width} />
                          <SkeletonText size="xs" width="35%" />
                        </div>
                      </div>
                      <Skeleton className="h-5 w-16 rounded-full" />
                      <div className="mt-auto space-y-1.5">
                        <SkeletonText width="70%" />
                        <SkeletonText width="9rem" />
                        <ProgressBarSkeleton />
                      </div>
                      <Skeleton className="absolute top-3 right-3 size-9 rounded-lg" />
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        </SkeletonGroup>
      </div>
    </div>
  );
}

/**
 * The project shell's header while the Project loads: the name and its
 * facts are bars, Edit is the real link for a member who may update it.
 */
export function ProjectShellHeaderSkeleton({
  id,
  canEdit,
}: {
  id: string;
  canEdit: boolean;
}) {
  return (
    <header className="border-b px-6 py-3">
      <div className="flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex min-w-0 items-center gap-3">
          <h1 className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
            <span className="sr-only">Loading the Project</span>
            <SkeletonText size="lg" width="12rem" />
            <span className="flex items-center gap-2">
              <Skeleton className="h-5 w-16 rounded-full" />
              <SkeletonText width="8rem" />
            </span>
          </h1>
        </div>
        <div className="flex items-center gap-2">
          {canEdit ? (
            <Link
              href={pageHref("/app/projects/[id]/edit", { id })}
              className={buttonVariants({ variant: "outline" })}
            >
              <Pencil aria-hidden="true" />
              Edit
            </Link>
          ) : null}
          <Skeleton className="size-9 rounded-md" />
        </div>
      </div>
    </header>
  );
}

/** A ticked check list: Hide / show modules, Amenities. */
export function ModuleCheckListSkeleton({
  label = "Loading modules",
}: {
  label?: string;
}) {
  return (
    <SkeletonGroup label={label}>
      <ul className="bg-card divide-y rounded-xl border">
        {WIDTHS.slice(0, 4).map((width, row) => (
          <li key={row} className="flex items-center gap-3 px-4 py-3">
            <Skeleton className="size-4 shrink-0 rounded-[4px]" />
            <SkeletonText width={width} />
          </li>
        ))}
      </ul>
    </SkeletonGroup>
  );
}

/** Amenities and Common Developments: the real headings over tick lists. */
export function ProjectAmenitiesSkeleton() {
  return (
    <div className="w-full p-6">
      <div className="w-full max-w-4xl space-y-6">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold">
            Amenities and Common Developments
          </h2>
          <p className="text-muted-foreground text-sm">
            Site entries on this Project can be located at what you tick here.
          </p>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {KINDS.map((kind) => (
            <section
              key={kind.kind}
              className="bg-card min-w-0 space-y-3 rounded-xl border p-4 sm:p-6"
            >
              <div className="space-y-1">
                <h2 className="font-semibold">{kind.title}</h2>
                <p className="text-muted-foreground text-sm">{kind.hint}</p>
              </div>
              <ModuleCheckListSkeleton label={`Loading ${kind.title}`} />
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}

const FORM_CARD = "bg-card rounded-xl border";

/** A `FormCard` / `CollapsibleFormCard` header: icon square and the real title. */
function FormCardHeaderSkeleton({
  title,
  closed = false,
}: {
  title: string;
  closed?: boolean;
}) {
  return (
    <div
      className={
        closed
          ? "flex items-center gap-3 px-4 py-3 sm:px-5"
          : "flex items-center gap-3 border-b px-4 py-3 sm:px-5"
      }
    >
      <Skeleton className="size-8 shrink-0 rounded-lg" />
      <span className="text-base font-semibold">{title}</span>
      {closed ? <SkeletonText width="5rem" className="ml-auto" /> : null}
    </div>
  );
}

/**
 * The Project form while the Project or the Projects list loads: the open
 * Project card with its real labels, the closed Client, Contract and
 * Additional details cards, and the buttons.
 */
export function ProjectFormSkeleton() {
  return (
    <SkeletonGroup label="Loading the Project" className="space-y-4">
      <div className={FORM_CARD}>
        <FormCardHeaderSkeleton title="Project" />
        <div className="space-y-4 px-4 pt-4 pb-5 sm:px-5">
          <div className="flex items-center gap-3 border-b pb-4">
            <Skeleton className="size-16 shrink-0 rounded-lg" />
            <div className="flex-1 space-y-1">
              <span className="text-sm font-medium">Project logo</span>
              <SkeletonText size="xs" width="60%" />
            </div>
          </div>
          <FormSkeleton
            columns={2}
            actions={0}
            gridClassName="gap-4"
            controlClassName="h-10"
            fields={[
              { label: "Project name", wide: true },
              { label: "Project Type", control: "select" },
              { label: "Status", control: "select" },
              { label: "Start date" },
              { label: "Expected completion" },
              { label: "State", control: "select" },
              { label: "Project address", wide: true },
            ]}
          />
        </div>
      </div>
      {["Client", "Contract", "Additional details"].map((title) => (
        <div key={title} className={FORM_CARD}>
          <FormCardHeaderSkeleton title={title} closed />
        </div>
      ))}
      <div className="flex flex-wrap gap-2 pt-2">
        <Skeleton className="h-9 w-28" />
        <Skeleton className="h-9 w-20" />
      </div>
    </SkeletonGroup>
  );
}

/** New Project: the real header over the form skeleton. */
export function NewProjectSkeleton() {
  return (
    <div className="w-full p-6">
      <div className="w-full max-w-4xl space-y-6">
        <PageHeader
          back={{ label: "Projects", href: PROJECTS_PATH }}
          title="New Project"
          meta="Name it now; client, contract and dates can follow."
        />
        <ProjectFormSkeleton />
      </div>
    </div>
  );
}

/** Edit Project inside the project shell: the real heading over the form skeleton. */
export function EditProjectSkeleton() {
  return (
    <div className="w-full p-6">
      <div className="w-full max-w-4xl space-y-8">
        <section className="space-y-4">
          <h2 className="text-lg font-semibold">Edit Project</h2>
          <ProjectFormSkeleton />
        </section>
      </div>
    </div>
  );
}
