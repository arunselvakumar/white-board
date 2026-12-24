"use client";

import Link from "next/link";
import type { ReactNode } from "react";

import { type AppHref, pageHref } from "@/lib/page-href";

/** The people and Projects an Activity entry names, on every feed. */

export type ActivityProject = { id: string; name: string; canOpen: boolean };

type ActivityEmployee = {
  id: string;
  name: string;
  employeeCode: string | null;
  role: string | null;
  canOpen: boolean;
};

type CheckInPerson = {
  kind: "employee" | "vendor";
  id: string;
  name: string;
  canOpen: boolean;
};

/** A name in an entry: a link when the viewer may open its page. */
export function Named({
  href,
  children,
}: {
  href: AppHref | null;
  children: ReactNode;
}) {
  return href == null ? (
    <strong className="font-medium">{children}</strong>
  ) : (
    <Link
      href={href}
      className="text-primary font-medium underline-offset-4 hover:underline"
    >
      {children}
    </Link>
  );
}

/** A Project by name; a dash for one that is not known. */
export function ProjectName({ project }: { project: ActivityProject | null }) {
  return (
    <Named
      href={
        project?.canOpen === true
          ? pageHref("/app/projects/[id]", { id: project.id })
          : null
      }
    >
      {project?.name ?? "—"}
    </Named>
  );
}

/** An Employee's page (ADR CM-0055 §5). */
export function employeePageHref(id: string): AppHref {
  return pageHref("/app/staff/employees/[id]", { id });
}

/** Each kind of person's page. */
function personPage(kind: CheckInPerson["kind"], id: string): AppHref {
  switch (kind) {
    case "employee":
      return employeePageHref(id);
    case "vendor":
      return pageHref("/app/staff/vendors/[id]", { id });
  }
}

/** Who was checked in or out. */
export function CheckInPersonName({ person }: { person: CheckInPerson }) {
  return (
    <Named href={person.canOpen ? personPage(person.kind, person.id) : null}>
      {person.name}
    </Named>
  );
}

function EmployeeName({ employee }: { employee: ActivityEmployee }) {
  return (
    <Named href={employee.canOpen ? employeePageHref(employee.id) : null}>
      {employee.name}
    </Named>
  );
}

/** Who moved: the Employee's name, or "12 Employees" for a batch. */
export function EmployeesName({
  employees,
}: {
  employees: readonly ActivityEmployee[];
}) {
  const [only] = employees;
  if (employees.length === 1 && only != null)
    return <EmployeeName employee={only} />;
  return (
    <strong className="font-medium">{`${String(employees.length)} Employees`}</strong>
  );
}
