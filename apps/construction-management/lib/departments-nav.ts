import type { AccessDepartment } from "@/src/shared-kernel/access";
import {
  BriefcaseBusiness,
  Megaphone,
  Network,
  Users,
  UsersRound,
  type LucideIcon,
} from "lucide-react";

import { HRMS_PATH, hrmsSections } from "@/lib/hrms-nav";
import { MARKETING_PATH, marketingSections } from "@/lib/marketing-nav";
import { read, type MenuAccess, type MenuNeed } from "@/lib/menu-access";
import type { AppHref } from "@/lib/page-href";
import { STAFF_AREA_PATH, staffSections } from "@/lib/staff-nav";

/**
 * Departments (ADR CM-0046): the main menu's home for Human Resources and
 * Marketing. Each department has a page of cards, one per screen, in the
 * same groups its submenu had. Not the Masters list of the same name,
 * which holds trades (RCC, Plumbing).
 */
export const DEPARTMENTS_PATH = "/app/departments";

/** A card on a department's page, or a department's own card. */
export type DepartmentCard = {
  href: AppHref;
  label: string;
  description: string;
  icon: LucideIcon;
};

/**
 * A labelled run of cards; a page with one group can leave the label out.
 * In the sidebar (ADR CM-0047) a labelled group is a row that folds out
 * into its cards, with `icon`; an unlabelled one is a plain list of rows.
 */
export type DepartmentCardGroup = {
  label?: string;
  icon?: LucideIcon;
  sections: readonly DepartmentCard[];
};

export type Department = DepartmentCard & {
  /** As a Role switches it on or off (ADR CM-0072). */
  key: AccessDepartment;
  /** The addresses of the department's screens, for the sidebar's highlight. */
  areas: readonly string[];
};

/** Named as in the Permission Matrix (ADR CM-0072). */
export const ATTENDANCE_LEAVE_SALARY = "Attendance, leave and salary";

export const HUMAN_RESOURCES: Department = {
  key: "human_resources",
  href: "/app/departments/human-resources",
  label: "Human Resources",
  description:
    "Your Employees and their Roles, your Vendors, and attendance, leave and salary.",
  icon: UsersRound,
  areas: [STAFF_AREA_PATH, HRMS_PATH],
};

export const MARKETING_DEPARTMENT: Department = {
  key: "marketing",
  href: "/app/departments/marketing",
  label: "Marketing",
  description:
    "Visits to Prospect Companies, the Follow-ups owed after them, your Marketing Team and their reports.",
  icon: Megaphone,
  areas: [MARKETING_PATH],
};

/**
 * Manage Departments (ADR CM-0049): the Company's list of departments,
 * last under Departments for a Role with Departments Read. Not a
 * department itself, so the sidebar keeps the main menu on it.
 */
export const MANAGE_DEPARTMENTS: DepartmentCard & { needs: MenuNeed } = {
  needs: read("organization.departments"),
  href: "/app/departments/manage",
  label: "Manage Departments",
  description:
    "The list of your Company's departments. Add your own; Human Resources and Marketing are always there.",
  icon: Network,
};

function card({
  href,
  label,
  description,
  icon,
}: DepartmentCard): DepartmentCard {
  return { href, label, description, icon };
}

/**
 * Human Resources' cards the viewer's Role opens: Staff, then attendance,
 * leave and salary, one card per area with a page they may open (ADR CM-0059). A group with
 * no card is left out.
 */
export function humanResourcesGroups(
  access: MenuAccess,
): readonly DepartmentCardGroup[] {
  return [
    {
      label: "Staff",
      icon: Users,
      sections: staffSections(access).map(card),
    },
    {
      label: ATTENDANCE_LEAVE_SALARY,
      icon: BriefcaseBusiness,
      sections: hrmsSections(access).map(card),
    },
  ].filter((group) => group.sections.length > 0);
}

/** Marketing's cards: the entries the viewer's Role opens (ADR CM-0040 §1). */
export function marketingGroups(
  access: MenuAccess,
): readonly DepartmentCardGroup[] {
  const sections = marketingSections(access).map(card);
  return sections.length === 0 ? [] : [{ sections }];
}

export type VisibleDepartment = {
  department: Department;
  groups: readonly DepartmentCardGroup[];
};

/**
 * The departments the viewer may open, in menu order, each with its cards:
 * one whose screens the Role opens none of is left out (ADR CM-0059).
 */
export function visibleDepartments(access: MenuAccess): VisibleDepartment[] {
  return [
    { department: HUMAN_RESOURCES, groups: humanResourcesGroups(access) },
    { department: MARKETING_DEPARTMENT, groups: marketingGroups(access) },
  ].filter(({ groups }) => groups.length > 0);
}

function isUnder(pathname: string, base: string): boolean {
  return pathname === base || pathname.startsWith(`${base}/`);
}

/**
 * The department a path belongs to: its own page, or any screen of it
 * (Staff and HRMS for Human Resources, Marketing's pages for Marketing).
 */
export function activeDepartment(pathname: string): Department | undefined {
  return [HUMAN_RESOURCES, MARKETING_DEPARTMENT].find(
    (department) =>
      isUnder(pathname, department.href) ||
      department.areas.some((area) => isUnder(pathname, area)),
  );
}

/**
 * The department whose own menu the sidebar shows on this path (ADR
 * CM-0047): its page or any of its screens, when the viewer may open the
 * department. Elsewhere, or for a department the Role does not open (its
 * screens say so), the sidebar keeps the main menu.
 */
export function departmentMenuAt(
  pathname: string,
  access: MenuAccess,
): VisibleDepartment | undefined {
  const department = activeDepartment(pathname);
  if (department == null) return undefined;
  return visibleDepartments(access).find(
    (shown) => shown.department.key === department.key,
  );
}

/**
 * The card a path belongs to: the one whose address is the longest that
 * the path is on or under. `/app/hrms/attendance/team` is Attendance, not
 * the HRMS Dashboard at `/app/hrms`; `/app/marketing` alone is Marketing's
 * Dashboard.
 */
export function departmentCardAt(
  groups: readonly DepartmentCardGroup[],
  pathname: string,
): DepartmentCard | undefined {
  let best: DepartmentCard | undefined;
  for (const group of groups)
    for (const section of group.sections)
      if (
        isUnder(pathname, section.href) &&
        (best == null || section.href.length > best.href.length)
      )
        best = section;
  return best;
}
