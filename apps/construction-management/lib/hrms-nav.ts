import {
  CalendarClock,
  CalendarDays,
  CalendarHeart,
  CalendarOff,
  Clock,
  HardHat,
  IdCard,
  Layers,
  LayoutDashboard,
  ListChecks,
  MapPin,
  Receipt,
  Scale,
  Settings2,
  UserRound,
  Users,
  Wallet,
  WalletCards,
  type LucideIcon,
} from "lucide-react";
import {
  opened,
  read,
  type MenuAccess,
  type MenuNeed,
} from "@/lib/menu-access";
import type { AppHref } from "@/lib/page-href";

/** Where HRMS lives: Human Resources → HRMS (ADR CM-0034; Workspace → HRMS before it). */
export const HRMS_PATH = "/app/hrms";

export type HrmsPage = {
  href: AppHref;
  /** Tab label; short. */
  label: string;
  /** Page title. */
  title: string;
  description: string;
  icon: LucideIcon;
  /** The M3 ticket that builds the screen. */
  ticket: string;
  /** What the page's own read needs (ADR CM-0059). */
  needs: MenuNeed;
};

export type HrmsSectionKey =
  "dashboard" | "attendance" | "leave" | "salary" | "configuration";

export type HrmsSection = {
  key: HrmsSectionKey;
  label: string;
  /** The section's own path; a section with several pages redirects to the first. */
  href: AppHref;
  icon: LucideIcon;
  description: string;
  pages: readonly HrmsPage[];
};

const ATTENDANCE = `${HRMS_PATH}/attendance`;
const LEAVE = `${HRMS_PATH}/leave`;
const SALARY = `${HRMS_PATH}/salary`;
const CONFIGURATION = `${HRMS_PATH}/configuration`;

/**
 * The HRMS area: its sections (the tabs under HRMS and the HRMS cards on
 * the Human Resources page, ADR CM-0046) and each section's pages (the
 * sub-tabs). This is the one place HRMS navigation is defined. To build a screen, replace the
 * `HrmsComingSoon` in its `page.tsx`; to add a screen, add a page here and
 * its `page.tsx` under `app/app/hrms/`.
 */
export const HRMS_SECTIONS: readonly HrmsSection[] = [
  {
    key: "dashboard",
    label: "Dashboard",
    href: HRMS_PATH,
    icon: LayoutDashboard,
    description: "Who is in today, who is on leave, and what waits for you.",
    pages: [
      {
        href: HRMS_PATH,
        needs: read("hrms.hrms"),
        label: "Dashboard",
        title: "Human Resources Dashboard",
        description:
          "Today's snapshot (present, on leave, employees), the present/absent breakdown, the day-wise trend and pending approvals.",
        icon: LayoutDashboard,
        ticket: "CM-319",
      },
    ],
  },
  {
    key: "attendance",
    label: "Attendance",
    href: ATTENDANCE,
    icon: Clock,
    description:
      "Check in and out, every Employee's attendance, team attendance and approvals.",
    pages: [
      {
        href: `${ATTENDANCE}/my`,
        needs: read("hrms.attendance"),
        label: "My Attendance",
        title: "My Attendance",
        description:
          "Check in and out inside your office or site fence, close a missed checkout and add a back-dated day.",
        icon: UserRound,
        ticket: "CM-309",
      },
      {
        href: `${ATTENDANCE}/employees`,
        // The Projects' register, on an HRMS page: both menus (ADR CM-0071).
        needs: { all: [read("labour.attendance"), read("hrms.attendance")] },
        label: "All Employees",
        title: "Employee Attendance",
        description:
          "Who came when: take every Employee's attendance with a photo or by hand, at every Project or none.",
        icon: HardHat,
        ticket: "CM-0057",
      },
      {
        href: `${ATTENDANCE}/team`,
        needs: ["hrms.attendance", "view_all"],
        label: "Team",
        title: "Team Attendance",
        description: "Today's status of everyone you can see.",
        icon: Users,
        ticket: "CM-309",
      },
      {
        href: `${ATTENDANCE}/approvals`,
        needs: {
          any: [
            ["hrms.attendance", "approve"],
            ["hrms.attendance", "reject"],
          ],
        },
        label: "Approvals",
        title: "Attendance Approvals",
        description:
          "Back-dated days, missed checkouts and out-of-fence check-ins waiting for a decision.",
        icon: ListChecks,
        ticket: "CM-309",
      },
      {
        href: `${ATTENDANCE}/monthly`,
        needs: ["hrms.attendance", "report"],
        label: "Monthly",
        title: "Monthly Attendance",
        description:
          "Each member's month: present, half days, absent, leave, holidays and hours.",
        icon: CalendarDays,
        ticket: "CM-309",
      },
    ],
  },
  {
    key: "leave",
    label: "Leave",
    href: LEAVE,
    icon: CalendarOff,
    description: "Apply for leave, approve requests and see who is away.",
    pages: [
      {
        href: `${LEAVE}/my`,
        needs: read("hrms.leaves"),
        label: "My Leaves",
        title: "My Leaves",
        description:
          "Apply for leave, see your balances and credit history, and ask to cancel.",
        icon: UserRound,
        ticket: "CM-313",
      },
      {
        href: `${LEAVE}/approvals`,
        needs: {
          any: [
            ["hrms.leaves", "approve"],
            ["hrms.leaves", "reject"],
          ],
        },
        label: "Approvals",
        title: "Leave Approvals",
        description:
          "Pending, approved and rejected requests, and cancellation requests.",
        icon: ListChecks,
        ticket: "CM-313",
      },
      {
        href: `${LEAVE}/team`,
        needs: ["hrms.leaves", "view_all"],
        label: "Team",
        title: "Team Leaves",
        description: "Who is on leave, and when.",
        icon: Users,
        ticket: "CM-313",
      },
    ],
  },
  {
    key: "salary",
    label: "Salary",
    href: SALARY,
    icon: Wallet,
    description: "Monthly salary, advances and payslips.",
    pages: [
      {
        href: `${SALARY}/my`,
        needs: read("hrms.salaries"),
        label: "My Salary",
        title: "My Salary",
        description: "Your payslips, month by month.",
        icon: Receipt,
        ticket: "CM-317",
      },
      {
        href: `${SALARY}/team`,
        needs: {
          all: [read("hrms.salaries"), ["hrms.salaries", "view_all"]],
        },
        label: "Team Salary",
        title: "Team Salary",
        description:
          "Calculate the month's salary, pay an advance, approve and mark salaries paid.",
        icon: WalletCards,
        ticket: "CM-317",
      },
    ],
  },
  {
    key: "configuration",
    label: "Configuration",
    href: CONFIGURATION,
    icon: Settings2,
    description: "Settings, fences, holidays, shifts, leave and salary set-up.",
    pages: [
      {
        href: `${CONFIGURATION}/settings`,
        needs: read("hrms.settings"),
        label: "Settings",
        title: "Human Resources Settings",
        description:
          "GPS check-in, grace period, working hours and days, leave rules and salary day.",
        icon: Settings2,
        ticket: "CM-303",
      },
      {
        href: `${CONFIGURATION}/branches`,
        needs: read("hrms.settings"),
        label: "Branches & Sites",
        title: "Branches & Sites",
        description:
          "Office branches and Project site fences people check in at.",
        icon: MapPin,
        ticket: "CM-304",
      },
      {
        href: `${CONFIGURATION}/holidays`,
        needs: read("hrms.holidays"),
        label: "Holidays",
        title: "Holidays",
        description:
          "National, festival and Company holidays; import from Excel.",
        icon: CalendarHeart,
        ticket: "CM-305",
      },
      {
        href: `${CONFIGURATION}/shifts`,
        needs: read("hrms.shifts"),
        label: "Shifts",
        title: "Shifts",
        description: "Shift templates and rotations.",
        icon: Clock,
        ticket: "CM-306",
      },
      {
        href: `${CONFIGURATION}/shift-management`,
        needs: read("hrms.shifts"),
        label: "Shift Management",
        title: "Shift Management",
        description: "Who works which shift or rotation, until changed.",
        icon: CalendarClock,
        ticket: "CM-307",
      },
      {
        href: `${CONFIGURATION}/leave-types`,
        needs: read("hrms.leave_structures"),
        label: "Leave Types & Structures",
        title: "Leave Types & Structures",
        description:
          "Kinds of leave, how they are credited, and the bundles members get.",
        icon: Layers,
        ticket: "CM-310",
      },
      {
        href: `${CONFIGURATION}/leave-balances`,
        needs: ["hrms.leaves", "view_all"],
        label: "Leave Balances",
        title: "Leave Balances",
        description:
          "Each member's balances: initialise, accrue, carry forward and adjust.",
        icon: Scale,
        ticket: "CM-311",
      },
      {
        href: `${CONFIGURATION}/salary-structures`,
        needs: read("hrms.salary_structures"),
        label: "Salary Structures",
        title: "Salary Structures",
        description:
          "Earnings components, PF, ESI, professional tax and other deductions.",
        icon: Receipt,
        ticket: "CM-314",
      },
      {
        href: `${CONFIGURATION}/employees`,
        needs: read("hrms.employees"),
        label: "Employees",
        title: "Employees",
        description:
          "Each member's salary structure and base salary: Configured or Not Set.",
        icon: IdCard,
        ticket: "CM-315",
      },
    ],
  },
];

/**
 * The sections with a page the viewer may open, each with only those pages
 * (ADR CM-0059).
 */
export function hrmsSections(access: MenuAccess): readonly HrmsSection[] {
  return HRMS_SECTIONS.flatMap((section) => {
    const pages = opened(access, section.pages);
    return pages.length === 0 ? [] : [{ ...section, pages }];
  });
}

/**
 * Where a section with several pages opens: the first page the viewer may
 * open, else its first page, which says there is no access.
 */
export function hrmsSectionHome(
  access: MenuAccess,
  key: HrmsSectionKey,
): AppHref {
  const home = (sections: readonly HrmsSection[]) =>
    sections.find((section) => section.key === key)?.pages[0]?.href;
  return home(hrmsSections(access)) ?? home(HRMS_SECTIONS) ?? HRMS_PATH;
}

/** Every HRMS page, in navigation order. */
export const HRMS_PAGES: readonly HrmsPage[] = HRMS_SECTIONS.flatMap(
  (section) => section.pages,
);

function within(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** The section a path belongs to; the Dashboard only on the HRMS page itself. */
export function activeHrmsSection(pathname: string): HrmsSection | undefined {
  return (
    HRMS_SECTIONS.find(
      (section) =>
        section.key !== "dashboard" && within(pathname, section.href),
    ) ?? (pathname === HRMS_PATH ? HRMS_SECTIONS[0] : undefined)
  );
}

/** The page a path belongs to (its page or anything under it). */
export function activeHrmsPage(pathname: string): HrmsPage | undefined {
  return activeHrmsSection(pathname)?.pages.find((page) =>
    page.href === HRMS_PATH
      ? pathname === HRMS_PATH
      : within(pathname, page.href),
  );
}

/** A page by its href; for page metadata and placeholders. */
export function hrmsPage(href: string): HrmsPage {
  const page = HRMS_PAGES.find((item) => item.href === href);
  if (page == null) throw new Error(`No HRMS page for ${href}`);
  return page;
}
