import {
  Handshake,
  HardHat,
  Layers,
  ShieldCheck,
  Users,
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
export const STAFF_PATH = `${STAFF_AREA_PATH}/office-staff`;
export const ROLES_PATH = `${STAFF_AREA_PATH}/roles`;

/**
 * The Staff group of Human Resources (ADR CM-0034, CM-0055), in menu order:
 * your own Employees, the Vendors you hire gangs from, the Grades an
 * Employee may be on (ADR CM-0056), the Office Staff who work in the
 * Company, and the Roles that decide what they may do (ADR CM-0030 §2).
 */
export const STAFF_SECTIONS: readonly StaffSection[] = [
  {
    href: EMPLOYEES_PATH,
    needs: read("masters.labours"),
    label: "Employees",
    title: "Employees",
    description:
      "Your own people on site, by Department and Role: wage, Projects, transfers, sign-in and Excel import.",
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
    href: STAFF_PATH,
    needs: read("organization.team_members"),
    label: "Office Staff",
    title: "Office Staff",
    description:
      "Your office staff: their details, Projects, Role and how they sign in.",
    icon: Users,
  },
  {
    href: ROLES_PATH,
    // The page opens for whoever gives Staff their Roles too (ADR CM-0030).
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

export function staffPath(id: string): AppHref {
  return pageHref("/app/staff/office-staff/[id]", { id });
}

export function employeePagePath(id: string): AppHref {
  return pageHref("/app/staff/employees/[id]", { id });
}

export function vendorPagePath(id: string): AppHref {
  return pageHref("/app/staff/vendors/[id]", { id });
}

export function rolePath(id: string): AppHref {
  return pageHref("/app/staff/roles/[id]", { id });
}

/** "1 Staff member", "3 Staff": list totals and Role counts. */
export function staffCount(count: number): string {
  return count === 1 ? "1 Staff member" : `${String(count)} Staff`;
}

/** "1 Employee", "3 Employees". */
export function employeeCount(count: number): string {
  return count === 1 ? "1 Employee" : `${String(count)} Employees`;
}

/**
 * Who is on a Role (ADR CM-0055 §2): "3 Staff", "3 Staff · 12 Employees",
 * "12 Employees"; "0 Staff" for nobody. `joiner` puts " and " in a
 * sentence.
 */
export function roleMembersLabel(
  counts: { userCount: number; employeeCount: number },
  joiner = " · ",
): string {
  if (counts.employeeCount === 0) return staffCount(counts.userCount);
  if (counts.userCount === 0) return employeeCount(counts.employeeCount);
  return `${staffCount(counts.userCount)}${joiner}${employeeCount(counts.employeeCount)}`;
}
