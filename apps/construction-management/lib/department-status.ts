import { visibleDepartments } from "@/lib/departments-nav";
import {
  effectiveGrants,
  grantedCount,
  menusOfDepartment,
  supportedCount,
} from "@/lib/permission-matrix";
import type {
  AccessDepartment,
  PermissionGrants,
} from "@/src/shared-kernel/access";

/** What a department's switch and ticks come to, in words. */
export function departmentStatus(
  department: AccessDepartment,
  value: PermissionGrants,
  offDepartments: readonly AccessDepartment[],
): { text: string; hidden: boolean } {
  const menus = menusOfDepartment(department);
  const granted = grantedCount(value, menus);
  if (offDepartments.includes(department)) {
    const kept =
      granted === 0
        ? ""
        : granted === 1
          ? " Your 1 tick comes back if you turn it on."
          : ` Your ${String(granted)} ticks come back if you turn it on.`;
    return { text: `Off. Hidden completely.${kept}`, hidden: false };
  }
  const shown = visibleDepartments({
    owner: false,
    grants: effectiveGrants(value, offDepartments),
  }).some((item) => item.department.key === department);
  return shown
    ? {
        text: `On. ${String(granted)} of ${String(supportedCount(menus))} permissions.`,
        hidden: false,
      }
    : {
        text: "On, but still hidden. Tick View on at least one feature.",
        hidden: true,
      };
}
