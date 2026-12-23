"use client";

import { useId, useMemo } from "react";

import { mainMenuAreas } from "@/app/app/_components/app-shell/main-menu-areas";
import { MANAGE_DEPARTMENTS, visibleDepartments } from "@/lib/departments-nav";
import { opens } from "@/lib/menu-access";
import { effectiveGrants } from "@/lib/permission-matrix";
import type {
  AccessDepartment,
  PermissionGrants,
} from "@/src/shared-kernel/access";

/**
 * The main menu this Role alone gives, built by the menu's own rules (ADR
 * CM-0059), so it changes as the matrix does (ADR CM-0072). Departments
 * are opened out to their screens.
 */
export function RoleMenuPreview({
  value,
  offDepartments,
}: {
  value: PermissionGrants;
  offDepartments: readonly AccessDepartment[];
}) {
  const headingId = useId();
  const { areas, departments, canManage, attendance } = useMemo(() => {
    const access = {
      owner: false,
      grants: effectiveGrants(value, offDepartments),
    };
    return {
      areas: mainMenuAreas(access),
      departments: visibleDepartments(access),
      canManage: opens(access, MANAGE_DEPARTMENTS.needs),
      attendance: access.grants["labour.attendance"]?.includes("read") === true,
    };
  }, [value, offDepartments]);
  const hasDepartments = departments.length > 0 || canManage;
  return (
    <aside
      aria-labelledby={headingId}
      className="bg-sidebar text-sidebar-foreground rounded-xl px-3 py-4 xl:sticky xl:top-[calc(1.5rem+var(--page-top))] xl:max-h-[calc(100dvh-3rem-var(--page-top))] xl:overflow-y-auto"
    >
      <h3 id={headingId} className="px-2 font-semibold">
        What this Role sees
      </h3>
      <p className="text-sidebar-foreground/65 px-2 pb-3 text-xs">
        Their main menu. It changes as you tick.
      </p>
      {areas.length === 0 ? (
        <p className="px-2 text-sm">
          Nothing yet. Tick View on a menu to open it.
        </p>
      ) : (
        <ul className="space-y-0.5 text-sm">
          {areas.map((area) =>
            area.href === "/app/departments" ? (
              <li
                key={area.href}
                className="bg-sidebar-accent rounded-lg px-2 py-2"
              >
                <span className="font-semibold">{area.item.label}</span>
                <ul className="mt-2 space-y-2 pl-3">
                  {departments.map(({ department, groups }) => (
                    <li key={department.key}>
                      <span className="font-medium">{department.label}</span>
                      <ul className="text-sidebar-foreground/70 mt-1 space-y-1 pl-3">
                        {groups.flatMap((group) =>
                          group.sections.map((section) => (
                            <li key={section.href}>{section.label}</li>
                          )),
                        )}
                      </ul>
                    </li>
                  ))}
                  {canManage ? (
                    <li className="font-medium">{MANAGE_DEPARTMENTS.label}</li>
                  ) : null}
                </ul>
              </li>
            ) : (
              <li key={area.href} className="px-2 py-2">
                {area.item.label}
              </li>
            ),
          )}
        </ul>
      )}
      {hasDepartments ? null : (
        <p className="border-sidebar-border text-sidebar-foreground/80 mt-3 border-t px-2 pt-3 text-xs">
          Departments is not in their menu, and links to its pages are refused.
          {attendance
            ? " Attendance inside a Project still works: it is under Project Management."
            : null}
        </p>
      )}
    </aside>
  );
}
