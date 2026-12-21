"use client";

import { MANAGE_DEPARTMENTS, activeDepartment } from "@/lib/departments-nav";

import { AreaNavMenu, type AreaNavGroup } from "./area-nav-menu";
import { DEPARTMENTS_LABEL } from "./departments-menu";

/**
 * Departments in the sidebar (ADR CM-0046): one row to the Departments
 * page of cards (ADR CM-0060). Opening a department there swaps the
 * sidebar to the department's own menu (`department-menu.tsx`, ADR
 * CM-0047). While the menu search has a query (`listEntries`), the
 * departments and screens it matched (`groups`, `departments-menu.ts`) are
 * listed under the row. It is lit on Manage Departments (ADR CM-0049) too.
 */
export function DepartmentsNavMenu({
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
      href="/app/departments"
      label={DEPARTMENTS_LABEL}
      groups={groups}
      currentHref={
        activeDepartment(pathname)?.href ??
        (pathname === MANAGE_DEPARTMENTS.href ||
        pathname.startsWith(`${MANAGE_DEPARTMENTS.href}/`)
          ? MANAGE_DEPARTMENTS.href
          : undefined)
      }
      pathname={pathname}
      buttonClassName={buttonClassName}
      listEntries={listEntries}
    />
  );
}
