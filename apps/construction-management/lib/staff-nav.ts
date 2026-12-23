import {
  Handshake,
  HardHat,
  Layers,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";
import {
  opened,
  read,
  type MenuAccess,
  type MenuNeed,
} from "@/lib/menu-access";
import { pageHref, type AppHref } from "@/lib/page-href";

export type StaffSection = {
  href: AppHref;
  /** Sidebar label. */
  label: string;
  title: string;
  description: string;
  icon: LucideIcon;
  /** What its page needs (ADR CM-0059). */
  needs: MenuNeed;
};

/** The Staff area of Human Resources; every page in the group lives under it. */
export const STAFF_AREA_PATH = "/app/staff";

export const EMPLOYEES_PATH = `${STAFF_AREA_PATH}/employees`;
export const VENDORS_PATH = `${STAFF_AREA_PATH}/vendors`;
export const GRADES_PATH = `${STAFF_AREA_PATH}/grades`;
export const ROLES_PATH = `${STAFF_AREA_PATH}/roles`;

/**
 * The Staff group of Human Resources (ADR CM-0034, CM-0055, CM-0062), in
 * menu order: your Employees (everyone the Company employs, the Owner and
 * whoever signs in included), the Vendors you hire gangs from, the Grades
 * an Employee may be on (ADR CM-0056), and the Roles that decide what they
 * may do (ADR CM-0030 §2).
 */
export const STAFF_SECTIONS: readonly StaffSection[] = [
  {
    href: EMPLOYEES_PATH,
    needs: read("masters.labours"),
    label: "Employees",
    title: "Employees",
    description:
      "Everyone you employ, on site and in the office, by Department and Role: wage, Projects, transfers, sign-in and Excel import.",
    icon: HardHat,
  },
  {
    href: VENDORS_PATH,
    needs: read("masters.vendors"),
    label: "Vendor",
    title: "Vendors",
    description:
      "Labour gangs you hire by the head, with a rate card per shift.",
    icon: Handshake,
  },
  {
    href: GRADES_PATH,
    needs: read("masters.labours"),
    label: "Grades",
    title: "Grades",
    description:
      "Your grades, like G7 for skilled workers, and the Levels in each.",
    icon: Layers,
  },
  {
    href: ROLES_PATH,
    // The Permission Matrix's "Role Management" key opens it too (ADR CM-0062 §1).
    needs: {
      any: [read("organization.roles"), read("organization.team_members")],
    },
    label: "Role Management",
    title: "Role Management",
    description:
      "Roles and their Permission Matrix. Editing a Role changes access for everyone on it.",
    icon: ShieldCheck,
  },
];

/** The Staff entries the viewer may open, in menu order. */
export function staffSections(access: MenuAccess): readonly StaffSection[] {
  return opened(access, STAFF_SECTIONS);
}

/** The Staff section a path belongs to (its page or anything under it). */
export function activeStaffSection(pathname: string): StaffSection | undefined {
  return STAFF_SECTIONS.find(
    (section) =>
      pathname === section.href || pathname.startsWith(`${section.href}/`),
  );
}

export function employeePagePath(id: string): AppHref {
  return pageHref("/app/staff/employees/[id]", { id });
}

/** Employees with the Role filter set, main Role or not (ADR CM-0073). */
export function employeesOnRolePath(roleId: string): AppHref {
  return `${EMPLOYEES_PATH}?roleId=${encodeURIComponent(roleId)}`;
}

export function vendorPagePath(id: string): AppHref {
  return pageHref("/app/staff/vendors/[id]", { id });
}

export function rolePath(id: string): AppHref {
  return pageHref("/app/staff/roles/[id]", { id });
}

/** Add Role filled in from another Role, for Duplicate (ADR CM-0066). */
export function duplicateRolePath(id: string): AppHref {
  return `/app/staff/roles/new?from=${encodeURIComponent(id)}`;
}

/** Add Role with its Department filled in, for a Department's own Add Role (ADR CM-0069). */
export function addRolePath(departmentId: string | null): AppHref {
  return departmentId == null
    ? `${ROLES_PATH}/new`
    : `${ROLES_PATH}/new?department=${encodeURIComponent(departmentId)}`;
}

/** "1 Role", "3 Roles". */
export function roleCount(count: number): string {
  return count === 1 ? "1 Role" : `${String(count)} Roles`;
}

/** "1 Employee", "3 Employees": list totals and Role counts (ADR CM-0062 §1). */
export function employeeCount(count: number): string {
  return count === 1 ? "1 Employee" : `${String(count)} Employees`;
}
