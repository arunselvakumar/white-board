import {
  addDays,
  assertCalendarDate,
  daysBetween,
  type CalendarDate,
} from "@/src/shared-kernel/calendar-date";
import {
  conflict,
  DomainError,
  notFound,
} from "@/src/shared-kernel/domain-error";
import { newId } from "@/src/shared-kernel/ids";
import type { ListCursor } from "@/src/shared-kernel/list-cursor";

import {
  assertDistinctEmployees,
  priceDay,
  withPaidLeave,
  type DayMark,
  type PricedDay,
  type WageCard,
} from "../domain/labour-attendance";
import { sheetKeepsLogTimes } from "../domain/check-in";
import { monthOf } from "../domain/ledger";
import {
  ATTENDANCE_STATUSES,
  datesBetween,
  hoursFromTimes,
  hoursInHundredths,
  weekdayOf,
  type AttendanceStatus,
  type Weekday,
} from "../domain/wages";
import type {
  LabourCategoryDirectory,
  ProjectDirectory,
  RoleDirectory,
} from "./directories";

/**
 * An Employee as attendance needs them (ADR CM-0055 §3): who, their Role,
 * what they earn. Every Employee is on the sheet, whatever their Role.
 */
export type AttendanceEmployee = {
  id: string;
  name: string;
  employeeCode: string | null;
  roleId: string;
  isActive: boolean;
  labourCategoryId: string | null;
  weeklyHolidays: Weekday[];
  /** The current wages; a new or re-marked day is priced from these. */
  card: WageCard;
};

/** A marked day as stored: the live row, its snapshot and its overtime lines. */
export type StoredLabourDay = PricedDay & {
  id: string;
  workspaceId: string;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
  updatedBy: string;
};

/** One row of a save: a new day (`expectedUpdatedAt` null) or a change. */
export type LabourDayWrite = {
  id: string;
  day: PricedDay;
  expectedUpdatedAt: Date | null;
};

/** `on_leave` is every leave day; `paid_leave` only the paid ones. */
export type LabourDayStatusFilter = AttendanceStatus | "paid_leave";

export type LabourDayListParams = {
  workspaceId: string;
  projectId: string;
  from?: CalendarDate;
  to?: CalendarDate;
  employeeId?: string;
  status?: LabourDayStatusFilter;
  limit: number;
  /** Newest date first; the cursor's `createdAt` carries the attendance date. */
  after?: ListCursor;
  before?: ListCursor;
};

/**
 * The places a company-wide read or write covers (ADR CM-0057): the Projects
 * the viewer may open, and the Employees on no Project when they may see
 * every Employee.
 */
export type CompanyAttendanceScope = {
  /** Null is every Project. */
  projectIds: readonly string[] | null;
  noProject: boolean;
};

/**
 * Where labour attendance lives (Prisma in infrastructure). `save` and
 * `clear` are one transaction each: rows, overtime lines, ledger reversal
 * and reposting, and the audit events (ADR CM-0004). A stale
 * `expectedUpdatedAt`, or a second live row for an Employee and date, is 409
 * `ATTENDANCE_CHANGED` with `details.employeeId`.
 */
export type LabourAttendanceStore = {
  /** Today in the Company's time zone. */
  today(workspaceId: string): Promise<CalendarDate>;
  /** Live (not deleted) Employees among `ids`, active or not. */
  employees(
    workspaceId: string,
    ids: readonly string[],
  ): Promise<Map<string, AttendanceEmployee>>;
  /**
   * Which Employees worked on `projectId` on `date` (transfer history); a
   * Employee may be on several Projects (ADR CM-0033).
   */
  onProject(
    workspaceId: string,
    ids: readonly string[],
    projectId: string,
    date: CalendarDate,
  ): Promise<Set<string>>;
  /** Active Employees on the Project on `date`, by name. */
  employeesOn(
    workspaceId: string,
    projectId: string,
    date: CalendarDate,
  ): Promise<AttendanceEmployee[]>;
  /**
   * Every active Employee who had joined by `date`, by name, with the
   * Projects they were on that day (transfer history); none is an empty list.
   */
  roster(
    workspaceId: string,
    date: CalendarDate,
  ): Promise<{ employee: AttendanceEmployee; projectIds: string[] }[]>;
  /**
   * Live rows of these Employees on `projectId` on `date`; a null Project
   * is the days under no Project.
   */
  daysOf(
    workspaceId: string,
    employeeIds: readonly string[],
    projectId: string | null,
    date: CalendarDate,
  ): Promise<StoredLabourDay[]>;
  findById(workspaceId: string, id: string): Promise<StoredLabourDay | null>;
  /** Live rows of a Project between two dates (inclusive), oldest first. */
  daysBetween(
    workspaceId: string,
    projectId: string,
    from: CalendarDate,
    to: CalendarDate,
  ): Promise<StoredLabourDay[]>;
  /** Live rows of every place in `scope` between two dates, oldest first. */
  companyDaysBetween(
    workspaceId: string,
    scope: CompanyAttendanceScope,
    from: CalendarDate,
    to: CalendarDate,
  ): Promise<StoredLabourDay[]>;
  list(
    params: LabourDayListParams,
  ): Promise<{ items: StoredLabourDay[]; total: number; hasMore: boolean }>;
  /**
   * Writes every day in one transaction, after locking the Employees' rows
   * (404 `EMPLOYEE_NOT_FOUND` when one was deleted meanwhile).
   */
  save(input: {
    workspaceId: string;
    writes: readonly LabourDayWrite[];
    /** Audit wording: a mark, or "Mark Paid Leave". */
    reason: "marked" | "paid_leave";
    by: string;
    now: Date;
  }): Promise<void>;
  clear(input: {
    workspaceId: string;
    days: readonly { day: StoredLabourDay; expectedUpdatedAt: Date }[];
    by: string;
    now: Date;
  }): Promise<void>;
  /** Names of Employees by id, including inactive and deleted ones. */
  employeeNames(
    workspaceId: string,
    ids: readonly string[],
  ): Promise<Map<string, { name: string; employeeCode: string | null }>>;
  /** Live, enabled Labour Categories for the overtime picker, by name. */
  categoryOptions(workspaceId: string): Promise<{ id: string; name: string }[]>;
};

/** Who is marking, for the back-dated guard. */
export type LabourAttendanceActor = {
  workspaceId: string;
  userId: string;
  role: "owner" | "member";
};

/** The kernel's back-dated entry policy, `module = labour_attendance`. */
export type LabourAttendanceBackdatedGuard = {
  assert(
    action: "create" | "edit",
    actor: LabourAttendanceActor,
    date: CalendarDate,
  ): Promise<void>;
};

type Ref = { id: string; name: string };

export type LabourOvertimeReadModel = {
  labourCategoryId: string | null;
  /** Null when there is no category, or it was deleted from Masters. */
  labourCategoryName: string | null;
  /** Decimal hours. */
  hours: string;
  ratePerHour: number;
  amount: number;
  /** Hours worked out from the day's times (ADR CM-0011). */
  fromTimes: boolean;
};

export type LabourAttendanceDayReadModel = {
  id: string;
  /** Null: marked under no Project (ADR CM-0057). */
  projectId: string | null;
  employeeId: string;
  employeeName: string;
  employeeCode: string | null;
  date: CalendarDate;
  status: AttendanceStatus;
  isPaidLeave: boolean;
  shift: string | null;
  checkIn: string | null;
  checkOut: string | null;
  breakMinutes: number | null;
  /** The times follow the Check-In log (ADR CM-0043). */
  timesFromCheckIn: boolean;
  /** Snapshot of the Employee's working hours a day. */
  workingHours: string;
  /** check-out − check-in − break; null without both times. */
  workedHours: string | null;
  wageType: WageCard["wageType"];
  /** Snapshot: wage per day or per month the day was priced at. */
  wageRate: number;
  /** What the day pays before overtime. */
  earned: number;
  overtime: LabourOvertimeReadModel[];
  overtimeHours: string;
  overtimeAmount: number;
  /** earned + overtime. */
  total: number;
  createdAt: Date;
  updatedAt: Date;
};

export type LabourSheetRowReadModel = {
  employeeId: string;
  name: string;
  employeeCode: string | null;
  labourCategory: Ref | null;
  /** The Employee's Role (ADR CM-0055 §2); null once it was deleted. */
  role: Ref | null;
  weeklyHolidays: number[];
  wageType: WageCard["wageType"] | null;
  wagePerDay: number | null;
  wagePerMonth: number | null;
  overtimeWagePerHour: number | null;
  /** Decimal hours a day; null for an Employee no longer listed. */
  workingHoursPerDay: string | null;
  /** Active and on this Project on the date: the row can be marked. */
  canMark: boolean;
  isActive: boolean;
  onProject: boolean;
  /** The date is one of the Employee's weekly holidays. */
  isWeeklyHoliday: boolean;
  /** Pre-fill for an unmarked row: Holiday on a weekly holiday, else yesterday's status. */
  suggestedStatus: AttendanceStatus | null;
  /** The previous day's mark ("Copy yesterday"), in any Project. */
  yesterday: {
    status: AttendanceStatus;
    isPaidLeave: boolean;
    shift: string | null;
    checkIn: string | null;
    checkOut: string | null;
    breakMinutes: number | null;
  } | null;
  attendance: LabourAttendanceDayReadModel | null;
};

export type LabourSheetTotals = {
  marked: number;
  present: number;
  halfDay: number;
  absent: number;
  onLeave: number;
  holiday: number;
  earned: number;
  overtimeAmount: number;
};

export type LabourSheetReadModel = {
  projectId: string;
  date: CalendarDate;
  employees: LabourSheetRowReadModel[];
  /** For the overtime line picker. */
  labourCategories: Ref[];
  totals: LabourSheetTotals;
};

/** An Employee at one place: one of their Projects, or no Project. */
export type CompanySheetRowReadModel = LabourSheetRowReadModel & {
  project: Ref | null;
  /** Rows this Employee has on the sheet; each is marked and paid apart. */
  places: number;
};

/** The company-wide sheet (ADR CM-0057): every Employee the viewer may see. */
export type CompanySheetReadModel = {
  date: CalendarDate;
  employees: CompanySheetRowReadModel[];
  labourCategories: Ref[];
  totals: LabourSheetTotals;
};

/** P, H (half day), A, L (unpaid leave), PL (paid leave), HO (holiday). */
export type DayCode = "P" | "H" | "A" | "L" | "PL" | "HO";

export type LabourMonthTotals = {
  present: number;
  halfDay: number;
  absent: number;
  leave: number;
  paidLeave: number;
  holiday: number;
  overtimeHours: string;
  earned: number;
  overtimeAmount: number;
  total: number;
};

export type LabourMonthReadModel = {
  /** Null for the company-wide grid. */
  projectId: string | null;
  month: string;
  from: CalendarDate;
  to: CalendarDate;
  dates: CalendarDate[];
  employees: {
    employeeId: string;
    name: string;
    employeeCode: string | null;
    /**
     * Marked dates only, one each: a day at two places takes the better
     * status and adds up the overtime and wages.
     */
    days: {
      date: CalendarDate;
      attendanceId: string;
      code: DayCode;
      status: AttendanceStatus;
      isPaidLeave: boolean;
      overtimeHours: string;
      earned: number;
      overtimeAmount: number;
    }[];
    totals: LabourMonthTotals;
  }[];
  /** Per date, headcount by code (marked dates only). */
  dayCounts: {
    date: CalendarDate;
    present: number;
    halfDay: number;
    marked: number;
  }[];
  totals: LabourMonthTotals;
};

export type MarkLabourDayInput = {
  actor: LabourAttendanceActor;
  projectId: string;
  date: string;
  marks: readonly DayMark[];
  /**
   * The `updatedAt` of each already-marked row this save changes, by
   * Employee. A marked row without an entry (or with a stale one) is 409
   * `ATTENDANCE_CHANGED`, so a stale screen never overwrites a newer mark.
   */
  expected?: Readonly<Record<string, Date>>;
  /** `labour.attendance` create on the Project (new days). */
  canCreate: boolean;
  /** `labour.attendance` update on the Project (re-marking). */
  canEdit: boolean;
};

/** One place's marks in a company-wide save (ADR CM-0057). */
export type CompanyMarkGroup = {
  projectId: string | null;
  marks: readonly DayMark[];
  expected?: Readonly<Record<string, Date>>;
};

export type CompanyClearGroup = {
  projectId: string | null;
  employeeIds: readonly string[];
  expected: Readonly<Record<string, Date>>;
};

const MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;

/** The longest range the recorded list reads at once. */
export const MAX_RANGE_DAYS = 366;

/** Hundredths of an hour as a decimal string (`150` → `"1.5"`). */
export function formatHundredths(value: number): string {
  const whole = Math.floor(value / 100);
  const fraction = value % 100;
  if (fraction === 0) return String(whole);
  return `${String(whole)}.${String(fraction).padStart(2, "0").replace(/0$/, "")}`;
}

export function dayCode(
  status: AttendanceStatus,
  isPaidLeave: boolean,
): DayCode {
  switch (status) {
    case "present":
      return "P";
    case "half_day":
      return "H";
    case "absent":
      return "A";
    case "on_leave":
      return isPaidLeave ? "PL" : "L";
    case "holiday":
      return "HO";
  }
}

function overtimeHundredths(day: PricedDay): number {
  return day.overtime.reduce(
    (sum, line) => sum + hoursInHundredths(line.hours),
    0,
  );
}

function overtimeAmountOf(day: PricedDay): number {
  return day.overtime.reduce((sum, line) => sum + line.amount, 0);
}

/** Hours worked on a day with both times (ADR CM-0011), else null. */
function workedHoursOf(day: PricedDay): string | null {
  if (day.checkIn == null || day.checkOut == null) return null;
  return hoursFromTimes({
    checkIn: day.checkIn,
    checkOut: day.checkOut,
    breakMinutes: day.breakMinutes ?? 0,
    workingHours: day.workingHours,
  }).worked;
}

/** A copy of a domain error with `employeeId` (and more) added to its details. */
function forEmployee(
  error: unknown,
  employeeId: string,
  extra: Record<string, unknown> = {},
): unknown {
  if (!(error instanceof DomainError)) return error;
  const details =
    error.details != null && typeof error.details === "object"
      ? (error.details as Record<string, unknown>)
      : {};
  return new DomainError(error.code, error.message, {
    kind: error.kind,
    details: { ...details, ...extra, employeeId },
  });
}

function rowError(
  code: string,
  message: string,
  kind: DomainError["kind"],
  details: Record<string, unknown>,
): DomainError {
  return new DomainError(code, message, { kind, details });
}

function emptyTotals(): LabourMonthTotals {
  return {
    present: 0,
    halfDay: 0,
    absent: 0,
    leave: 0,
    paidLeave: 0,
    holiday: 0,
    overtimeHours: "0",
    earned: 0,
    overtimeAmount: 0,
    total: 0,
  };
}

/** Best first: a day at two places takes the better one (ADR CM-0051). */
const CODE_RANK: readonly DayCode[] = ["P", "H", "PL", "L", "HO", "A"];

function codeOf(day: StoredLabourDay): DayCode {
  return dayCode(day.status, day.isPaidLeave);
}

/** The better of an Employee's days on one date. */
function betterDay(a: StoredLabourDay, b: StoredLabourDay): StoredLabourDay {
  return CODE_RANK.indexOf(codeOf(b)) < CODE_RANK.indexOf(codeOf(a)) ? b : a;
}

/**
 * Adds an Employee's date into running totals (overtime hours kept as
 * hundredths): counted once by its `best` day, paid for all of them.
 */
function addDate(
  totals: LabourMonthTotals & { hundredths?: number },
  best: StoredLabourDay,
  days: readonly StoredLabourDay[],
): void {
  switch (codeOf(best)) {
    case "P":
      totals.present += 1;
      break;
    case "H":
      totals.halfDay += 1;
      break;
    case "A":
      totals.absent += 1;
      break;
    case "L":
      totals.leave += 1;
      break;
    case "PL":
      totals.paidLeave += 1;
      break;
    case "HO":
      totals.holiday += 1;
      break;
  }
  for (const day of days) {
    const hundredths = (totals.hundredths ?? 0) + overtimeHundredths(day);
    totals.hundredths = hundredths;
    totals.overtimeHours = formatHundredths(hundredths);
    const overtime = overtimeAmountOf(day);
    totals.earned += day.earned;
    totals.overtimeAmount += overtime;
    totals.total += day.earned + overtime;
  }
}

/** An Employee at a place: the identity of a row and of a live day. */
function placeKey(employeeId: string, projectId: string | null): string {
  return `${employeeId}:${projectId ?? ""}`;
}

type SheetEntry = {
  employeeId: string;
  projectId: string | null;
  /** Null once deleted. */
  employee: AttendanceEmployee | null;
  canMark: boolean;
};

function inScope(
  scope: CompanyAttendanceScope,
  projectId: string | null,
): boolean {
  if (projectId == null) return scope.noProject;
  return scope.projectIds == null || scope.projectIds.includes(projectId);
}

function assertInScope(
  scope: CompanyAttendanceScope,
  groups: readonly { projectId: string | null }[],
): void {
  const seen = new Set<string | null>();
  for (const { projectId } of groups) {
    if (!inScope(scope, projectId))
      throw rowError(
        "PERMISSION_DENIED",
        "You do not have permission to do this. Ask the Owner to change your Permission Matrix.",
        "forbidden",
        { projectId },
      );
    if (seen.has(projectId))
      throw rowError(
        "PROJECT_REPEATED",
        "A Project appears twice in this request.",
        "invalid",
        { projectId },
      );
    seen.add(projectId);
  }
}

/** Adds the place to a row's error, so a company-wide sheet finds the row. */
async function atPlace<T>(
  projectId: string | null,
  run: () => Promise<T>,
): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (
      error instanceof DomainError &&
      error.details != null &&
      typeof error.details === "object" &&
      "employeeId" in error.details
    )
      throw new DomainError(error.code, error.message, {
        kind: error.kind,
        details: { ...error.details, projectId },
      });
    throw error;
  }
}

function assertMonth(month: string): void {
  if (!MONTH_RE.test(month))
    throw new DomainError(
      "MONTH_INVALID",
      `"${month}" is not a month (YYYY-MM).`,
    );
}

const NAMES = new Intl.Collator("en", { sensitivity: "base", numeric: true });

function stripHundredths(
  totals: LabourMonthTotals & { hundredths?: number },
): LabourMonthTotals {
  const { hundredths: _ignored, ...rest } = totals;
  return rest;
}

/**
 * Labour attendance (CM-210, CM-211): mark many Employees' day on a Project
 * in one command, clear days, "Mark Paid Leave", and the marking sheet,
 * recorded list and month grid. Menu access is checked by the route; the
 * create/update split, the back-dated guard and the concurrency check here.
 *
 * A new day is priced from the Employee's current wages. A re-marked day is
 * re-priced from the current wages too (the day changed, so it is a new
 * pricing); days that are not touched keep their snapshot. "Mark Paid
 * Leave" alone keeps the snapshot wage (`withPaidLeave`).
 */
export class LabourAttendanceHandlers {
  constructor(
    private readonly store: LabourAttendanceStore,
    private readonly projects: ProjectDirectory,
    private readonly labourCategories: LabourCategoryDirectory,
    private readonly roles: RoleDirectory,
    private readonly backdated: LabourAttendanceBackdatedGuard,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  private async assertProject(
    workspaceId: string,
    projectId: string,
  ): Promise<void> {
    const found = await this.projects.find(workspaceId, [projectId]);
    if (!found.has(projectId))
      throw notFound("PROJECT_NOT_FOUND", "This Project was not found.");
  }

  private async assertNotFuture(
    workspaceId: string,
    date: CalendarDate,
  ): Promise<void> {
    const today = await this.store.today(workspaceId);
    if (daysBetween(today, date) > 0)
      throw new DomainError(
        "ATTENDANCE_DATE_IN_FUTURE",
        "Attendance cannot be marked for a future date.",
        { details: { date, today } },
      );
  }

  /** Read models with Employee and category names. */
  private async readModels(
    workspaceId: string,
    days: readonly StoredLabourDay[],
  ): Promise<LabourAttendanceDayReadModel[]> {
    if (days.length === 0) return [];
    const [names, categories] = await Promise.all([
      this.store.employeeNames(
        workspaceId,
        days.map((day) => day.employeeId),
      ),
      this.labourCategories.find(workspaceId, [
        ...new Set(
          days.flatMap((day) =>
            day.overtime
              .map((line) => line.labourCategoryId)
              .filter((id): id is string => id != null),
          ),
        ),
      ]),
    ]);
    return days.map((day) => {
      const overtimeAmount = overtimeAmountOf(day);
      return {
        id: day.id,
        projectId: day.projectId,
        employeeId: day.employeeId,
        employeeName: names.get(day.employeeId)?.name ?? "",
        employeeCode: names.get(day.employeeId)?.employeeCode ?? null,
        date: day.date,
        status: day.status,
        isPaidLeave: day.isPaidLeave,
        shift: day.shift,
        checkIn: day.checkIn,
        checkOut: day.checkOut,
        breakMinutes: day.breakMinutes,
        timesFromCheckIn: day.timesFromCheckIn,
        workingHours: day.workingHours,
        workedHours: workedHoursOf(day),
        wageType: day.wageType,
        wageRate: day.wageRate,
        earned: day.earned,
        overtime: day.overtime.map((line) => ({
          labourCategoryId: line.labourCategoryId,
          labourCategoryName:
            line.labourCategoryId == null
              ? null
              : (categories.get(line.labourCategoryId)?.name ?? null),
          hours: line.hours,
          ratePerHour: line.ratePerHour,
          amount: line.amount,
          fromTimes: line.fromTimes,
        })),
        overtimeHours: formatHundredths(overtimeHundredths(day)),
        overtimeAmount,
        total: day.earned + overtimeAmount,
        createdAt: day.createdAt,
        updatedAt: day.updatedAt,
      };
    });
  }

  /**
   * Marks many Employees' day on a Project in one transaction (CM-210).
   * Every Employee must be live, active and on this Project on that date;
   * an Employee already marked that day needs their row's `updatedAt` in
   * `expected`. Returns the saved rows.
   */
  async markDay(
    input: MarkLabourDayInput,
  ): Promise<LabourAttendanceDayReadModel[]> {
    const { actor } = input;
    const workspaceId = actor.workspaceId;
    const date = assertCalendarDate(input.date.trim(), "DATE_INVALID");
    assertDistinctEmployees(input.marks);
    await this.assertNotFuture(workspaceId, date);
    const now = this.clock();
    const { writes, creates, edits } = await this.prepareMarks({
      ...input,
      workspaceId,
      date,
      now,
      step: 0,
    });
    if (creates) await this.backdated.assert("create", actor, date);
    if (edits) await this.backdated.assert("edit", actor, date);
    await this.store.save({
      workspaceId,
      writes,
      reason: "marked",
      by: actor.userId,
      now,
    });
    const ids = input.marks.map((mark) => mark.employeeId);
    const saved = await this.store.daysOf(
      workspaceId,
      ids,
      input.projectId,
      date,
    );
    const order = new Map(ids.map((id, index) => [id, index]));
    saved.sort(
      (a, b) => (order.get(a.employeeId) ?? 0) - (order.get(b.employeeId) ?? 0),
    );
    return this.readModels(workspaceId, saved);
  }

  /**
   * Marks Employees at any of their places in one transaction (ADR
   * CM-0057): each group as `markDay` marks a Project, and the group with no
   * Project for Employees who were on none that day. Returns how many days
   * were saved.
   */
  async markCompanyDay(input: {
    actor: LabourAttendanceActor;
    date: string;
    scope: CompanyAttendanceScope;
    groups: readonly CompanyMarkGroup[];
    canCreate: boolean;
    canEdit: boolean;
  }): Promise<number> {
    const { actor, groups, canCreate, canEdit } = input;
    const { workspaceId } = actor;
    const date = assertCalendarDate(input.date.trim(), "DATE_INVALID");
    assertInScope(input.scope, groups);
    for (const group of groups) assertDistinctEmployees(group.marks);
    await this.assertNotFuture(workspaceId, date);
    const now = this.clock();
    const writes: LabourDayWrite[] = [];
    let creates = false;
    let edits = false;
    for (const group of groups) {
      const prepared = await atPlace(group.projectId, () =>
        this.prepareMarks({
          ...group,
          workspaceId,
          date,
          canCreate,
          canEdit,
          now,
          step: writes.length,
        }),
      );
      writes.push(...prepared.writes);
      creates ||= prepared.creates;
      edits ||= prepared.edits;
    }
    if (creates) await this.backdated.assert("create", actor, date);
    if (edits) await this.backdated.assert("edit", actor, date);
    await this.store.save({
      workspaceId,
      writes,
      reason: "marked",
      by: actor.userId,
      now,
    });
    return writes.length;
  }

  /**
   * Who may be marked at a place on a date. Under no Project: Employees who
   * had joined and were on no live Project, and those already marked there
   * (a Project with an earlier first day may have come later).
   */
  private async markableAt(
    workspaceId: string,
    ids: readonly string[],
    projectId: string | null,
    date: CalendarDate,
    marked: readonly StoredLabourDay[],
  ): Promise<Set<string>> {
    if (projectId != null)
      return this.store.onProject(workspaceId, ids, projectId, date);
    const roster = await this.liveRoster(workspaceId, date);
    return new Set([
      ...marked.map((day) => day.employeeId),
      ...roster
        .filter((entry) => entry.projectIds.length === 0)
        .map((entry) => entry.employee.id),
    ]);
  }

  /** The roster with live Projects only; a deleted one counts as none. */
  private async liveRoster(workspaceId: string, date: CalendarDate) {
    const roster = await this.store.roster(workspaceId, date);
    const projects = await this.projects.find(workspaceId, [
      ...new Set(roster.flatMap((entry) => entry.projectIds)),
    ]);
    return roster.map((entry) => ({
      employee: entry.employee,
      projectIds: entry.projectIds.filter((id) => projects.has(id)),
    }));
  }

  /**
   * Checks and prices one place's marks: live, active Employees at that
   * place on the date, live overtime categories, the concurrency check and
   * the create/update split. Writes nothing.
   */
  private async prepareMarks(
    input: CompanyMarkGroup & {
      workspaceId: string;
      date: CalendarDate;
      canCreate: boolean;
      canEdit: boolean;
      now: Date;
      /** Days already prepared in this save, so new ids stay in order. */
      step: number;
    },
  ): Promise<{ writes: LabourDayWrite[]; creates: boolean; edits: boolean }> {
    const { workspaceId, date, now } = input;
    if (input.projectId != null)
      await this.assertProject(workspaceId, input.projectId);

    const ids = input.marks.map((mark) => mark.employeeId);
    const [employees, existingDays] = await Promise.all([
      this.store.employees(workspaceId, ids),
      this.store.daysOf(workspaceId, ids, input.projectId, date),
    ]);
    const onProject = await this.markableAt(
      workspaceId,
      ids,
      input.projectId,
      date,
      existingDays,
    );
    for (const mark of input.marks) {
      const employee = employees.get(mark.employeeId);
      if (employee == null)
        throw rowError(
          "EMPLOYEE_NOT_FOUND",
          "This Employee was not found.",
          "not_found",
          { employeeId: mark.employeeId },
        );
      if (!employee.isActive)
        throw rowError(
          "EMPLOYEE_INACTIVE",
          `${employee.name} is inactive. Activate them in Human Resources → Employees to mark attendance.`,
          "invalid",
          { employeeId: employee.id },
        );
      if (!onProject.has(employee.id))
        throw input.projectId == null
          ? rowError(
              "EMPLOYEE_NOT_WITHOUT_PROJECT",
              `${employee.name} was on a Project on ${date}, or had not joined yet. Reload to see where to mark them.`,
              "invalid",
              { employeeId: employee.id },
            )
          : rowError(
              "EMPLOYEE_NOT_ON_PROJECT",
              `${employee.name} was not on this Project on ${date}.`,
              "invalid",
              { employeeId: employee.id },
            );
    }

    // Overtime categories must be live.
    const categoryIds = new Set<string>();
    for (const mark of input.marks)
      for (const line of mark.overtime ?? [])
        if (line.labourCategoryId != null)
          categoryIds.add(line.labourCategoryId);
    const categories = await this.labourCategories.find(workspaceId, [
      ...categoryIds,
    ]);
    for (const mark of input.marks) {
      for (const line of mark.overtime ?? [])
        if (
          line.labourCategoryId != null &&
          !categories.has(line.labourCategoryId)
        )
          throw rowError(
            "LABOUR_CATEGORY_NOT_FOUND",
            "An overtime line's Labour Category was not found.",
            "invalid",
            {
              employeeId: mark.employeeId,
              labourCategoryId: line.labourCategoryId,
            },
          );
    }

    // Concurrency and the create/update split, per row.
    const existing = new Map(existingDays.map((day) => [day.employeeId, day]));
    const expected = input.expected ?? {};
    let creates = false;
    let edits = false;
    for (const mark of input.marks) {
      const row = existing.get(mark.employeeId);
      const seen = expected[mark.employeeId];
      const name = employees.get(mark.employeeId)?.name ?? "This Employee";
      if (row == null) {
        if (seen != null)
          throw conflict(
            "ATTENDANCE_CHANGED",
            `${name}'s day was cleared after you opened it. Reload to see the latest.`,
            { employeeId: mark.employeeId },
          );
        if (!input.canCreate)
          throw rowError(
            "PERMISSION_DENIED",
            "You do not have permission to mark new attendance.",
            "forbidden",
            { employeeId: mark.employeeId },
          );
        creates = true;
      } else {
        if (seen?.getTime() !== row.updatedAt.getTime())
          throw conflict(
            "ATTENDANCE_CHANGED",
            `${name}'s day was changed after you opened it. Reload to see the latest.`,
            { employeeId: mark.employeeId },
          );
        if (!input.canEdit)
          throw rowError(
            "PERMISSION_DENIED",
            "You do not have permission to change marked attendance.",
            "forbidden",
            { employeeId: mark.employeeId },
          );
        edits = true;
      }
    }
    const writes: LabourDayWrite[] = input.marks.map((mark, index) => {
      const employee = employees.get(mark.employeeId);
      if (employee == null) throw new Error("unreachable");
      // A line sent without a rate (a member without Financial cannot see
      // it) keeps the rate the saved day had for that category, so a
      // re-mark never silently resets a custom overtime rate. The line from
      // the times keeps the saved line from the times first.
      const saved = existing.get(mark.employeeId)?.overtime ?? [];
      const overtime = mark.overtime?.map((line) => {
        if (line.ratePerHour != null) return line;
        const fromTimes = line.fromTimes === true;
        const sameCategory = (old: (typeof saved)[number]) =>
          old.labourCategoryId === line.labourCategoryId;
        const kept =
          saved.find((old) =>
            fromTimes ? old.fromTimes : !old.fromTimes && sameCategory(old),
          ) ?? saved.find(sameCategory);
        return kept == null ? line : { ...line, ratePerHour: kept.ratePerHour };
      });
      let priced: PricedDay;
      try {
        priced = priceDay({
          mark: { ...mark, overtime },
          card: employee.card,
          projectId: input.projectId,
          date,
        });
      } catch (error) {
        throw forEmployee(error, mark.employeeId);
      }
      const row = existing.get(mark.employeeId);
      // Saved on the sheet, the day is the sheet's; its times still follow
      // the Check-In log only when sent back unchanged (ADR CM-0043 §3).
      const day: PricedDay = {
        ...priced,
        fromCheckIn: false,
        timesFromCheckIn: sheetKeepsLogTimes(row ?? null, priced),
      };
      return {
        id: row?.id ?? newId(now.getTime() + input.step + index),
        day,
        expectedUpdatedAt: row?.updatedAt ?? null,
      };
    });
    return { writes, creates, edits };
  }

  /**
   * Clears marked days on a Project: tombstones the rows and reverses their
   * ledger entries, all or none. Each row needs its `updatedAt` in `expected`.
   */
  async clearDay(input: {
    actor: LabourAttendanceActor;
    projectId: string;
    date: string;
    employeeIds: readonly string[];
    expected: Readonly<Record<string, Date>>;
  }): Promise<void> {
    const { actor } = input;
    const date = assertCalendarDate(input.date.trim(), "DATE_INVALID");
    const days = await this.prepareClear(actor.workspaceId, date, input);
    await this.backdated.assert("edit", actor, date);
    await this.store.clear({
      workspaceId: actor.workspaceId,
      days,
      by: actor.userId,
      now: this.clock(),
    });
  }

  /** Clears Employees' days at any of their places, all or none. */
  async clearCompanyDay(input: {
    actor: LabourAttendanceActor;
    date: string;
    scope: CompanyAttendanceScope;
    groups: readonly CompanyClearGroup[];
  }): Promise<void> {
    const { actor, groups } = input;
    const date = assertCalendarDate(input.date.trim(), "DATE_INVALID");
    assertInScope(input.scope, groups);
    const days: { day: StoredLabourDay; expectedUpdatedAt: Date }[] = [];
    for (const group of groups)
      days.push(
        ...(await atPlace(group.projectId, () =>
          this.prepareClear(actor.workspaceId, date, group),
        )),
      );
    await this.backdated.assert("edit", actor, date);
    await this.store.clear({
      workspaceId: actor.workspaceId,
      days,
      by: actor.userId,
      now: this.clock(),
    });
  }

  /** One place's days to clear, each as it was last seen. */
  private async prepareClear(
    workspaceId: string,
    date: CalendarDate,
    input: CompanyClearGroup,
  ): Promise<{ day: StoredLabourDay; expectedUpdatedAt: Date }[]> {
    if (input.employeeIds.length === 0)
      throw new DomainError(
        "ATTENDANCE_EMPTY",
        "Choose at least one Employee to clear.",
      );
    if (new Set(input.employeeIds).size !== input.employeeIds.length)
      throw new DomainError(
        "EMPLOYEE_MARKED_TWICE",
        "An Employee appears twice in this request.",
      );
    if (input.projectId != null)
      await this.assertProject(workspaceId, input.projectId);
    const days = await this.store.daysOf(
      workspaceId,
      input.employeeIds,
      input.projectId,
      date,
    );
    const byEmployee = new Map(days.map((day) => [day.employeeId, day]));
    return input.employeeIds.map((employeeId) => {
      const day = byEmployee.get(employeeId);
      if (day == null)
        throw rowError(
          "ATTENDANCE_NOT_FOUND",
          input.projectId == null
            ? "This Employee has no attendance without a Project that day."
            : "This Employee has no attendance on this Project that day.",
          "not_found",
          { employeeId },
        );
      const seen = input.expected[employeeId];
      if (seen?.getTime() !== day.updatedAt.getTime())
        throw conflict(
          "ATTENDANCE_CHANGED",
          "This day was changed after you opened it. Reload to see the latest.",
          { employeeId },
        );
      return { day, expectedUpdatedAt: seen };
    });
  }

  /**
   * "Mark Paid Leave" (`modules/08`): toggles Paid Leave on an On Leave day
   * and reposts its ledger entries. The snapshot wage stays.
   */
  async setPaidLeave(input: {
    actor: LabourAttendanceActor;
    attendanceId: string;
    isPaidLeave: boolean;
    expectedUpdatedAt: Date;
  }): Promise<LabourAttendanceDayReadModel> {
    const { actor } = input;
    const stored = await this.store.findById(
      actor.workspaceId,
      input.attendanceId,
    );
    if (stored == null)
      throw notFound("ATTENDANCE_NOT_FOUND", "This attendance was not found.");
    if (stored.updatedAt.getTime() !== input.expectedUpdatedAt.getTime())
      throw conflict(
        "ATTENDANCE_CHANGED",
        "This day was changed after you opened it. Reload to see the latest.",
        { employeeId: stored.employeeId },
      );
    let day: PricedDay;
    try {
      day = withPaidLeave(stored, input.isPaidLeave);
    } catch (error) {
      throw forEmployee(error, stored.employeeId);
    }
    await this.backdated.assert("edit", actor, stored.date);
    await this.store.save({
      workspaceId: actor.workspaceId,
      writes: [
        {
          id: stored.id,
          day: {
            employeeId: day.employeeId,
            projectId: day.projectId,
            date: day.date,
            status: day.status,
            isPaidLeave: day.isPaidLeave,
            shift: day.shift,
            checkIn: day.checkIn,
            checkOut: day.checkOut,
            breakMinutes: day.breakMinutes,
            workingHours: day.workingHours,
            wageType: day.wageType,
            wageRate: day.wageRate,
            earned: day.earned,
            overtime: day.overtime,
            fromCheckIn: false,
            timesFromCheckIn: day.timesFromCheckIn,
          },
          expectedUpdatedAt: input.expectedUpdatedAt,
        },
      ],
      reason: "paid_leave",
      by: actor.userId,
      now: this.clock(),
    });
    const saved = await this.store.findById(actor.workspaceId, stored.id);
    if (saved == null)
      throw notFound("ATTENDANCE_NOT_FOUND", "This attendance was not found.");
    const [model] = await this.readModels(actor.workspaceId, [saved]);
    if (model == null) throw new Error("unreachable");
    return model;
  }

  /** The Project of a marked day (null: none), for the route's access check. */
  async projectOf(workspaceId: string, id: string): Promise<string | null> {
    const day = await this.store.findById(workspaceId, id);
    if (day == null)
      throw notFound("ATTENDANCE_NOT_FOUND", "This attendance was not found.");
    return day.projectId;
  }

  /**
   * The marking sheet for a Project and date: every active Employee on the
   * Project that day (transfer history) with the day's row if marked, the
   * pre-fill hint, and Employees marked here who since became inactive
   * (read-only).
   */
  async sheet(
    workspaceId: string,
    projectId: string,
    rawDate: string,
  ): Promise<LabourSheetReadModel> {
    const date = assertCalendarDate(rawDate.trim(), "DATE_INVALID");
    await this.assertProject(workspaceId, projectId);
    const [onProject, marked, categoryOptions] = await Promise.all([
      this.store.employeesOn(workspaceId, projectId, date),
      this.store.daysBetween(workspaceId, projectId, date, date),
      this.store.categoryOptions(workspaceId),
    ]);
    const listed = new Set(onProject.map((employee) => employee.id));
    const otherIds = marked
      .map((day) => day.employeeId)
      .filter((id) => !listed.has(id));
    const [others, yesterday] = await Promise.all([
      this.store.employees(workspaceId, otherIds),
      this.store.daysOf(
        workspaceId,
        [...listed, ...otherIds],
        projectId,
        addDays(date, -1),
      ),
    ]);
    const { rows, totals } = await this.sheetRows({
      workspaceId,
      date,
      entries: [
        ...onProject.map((employee) => ({
          employeeId: employee.id,
          projectId,
          employee,
          canMark: true,
        })),
        ...otherIds.map((id) => ({
          employeeId: id,
          projectId,
          employee: others.get(id) ?? null,
          canMark: false,
        })),
      ],
      marked,
      yesterday,
    });
    return {
      projectId,
      date,
      employees: rows,
      labourCategories: categoryOptions,
      totals,
    };
  }

  /**
   * The company-wide sheet (ADR CM-0057): a row for every active Employee at
   * each Project in `scope` they were on that day, one under no Project for
   * those on none, and the days marked at a place the Employee has since
   * left (read-only). By name, then Project.
   */
  async companySheet(
    workspaceId: string,
    scope: CompanyAttendanceScope,
    rawDate: string,
  ): Promise<CompanySheetReadModel> {
    const date = assertCalendarDate(rawDate.trim(), "DATE_INVALID");
    const before = addDays(date, -1);
    const [roster, marked, yesterday, labourCategories] = await Promise.all([
      this.liveRoster(workspaceId, date),
      this.store.companyDaysBetween(workspaceId, scope, date, date),
      this.store.companyDaysBetween(workspaceId, scope, before, before),
      this.store.categoryOptions(workspaceId),
    ]);
    const entries: SheetEntry[] = roster.flatMap(({ employee, projectIds }) =>
      (projectIds.length === 0 ? [null] : projectIds)
        .filter((projectId) => inScope(scope, projectId))
        .map((projectId) => ({
          employeeId: employee.id,
          projectId,
          employee,
          canMark: true,
        })),
    );
    const listed = new Set(
      entries.map((entry) => placeKey(entry.employeeId, entry.projectId)),
    );
    const left = marked.filter(
      (day) => !listed.has(placeKey(day.employeeId, day.projectId)),
    );
    const others = await this.store.employees(
      workspaceId,
      left.map((day) => day.employeeId),
    );
    for (const day of left) {
      const employee = others.get(day.employeeId) ?? null;
      entries.push({
        employeeId: day.employeeId,
        projectId: day.projectId,
        employee,
        // Added to a Project from an earlier day: the day under no Project
        // can still be changed or cleared.
        canMark: day.projectId == null && employee?.isActive === true,
      });
    }
    const [projects, { rows, totals }] = await Promise.all([
      this.projects.find(
        workspaceId,
        entries.flatMap((entry) => entry.projectId ?? []),
      ),
      this.sheetRows({ workspaceId, date, entries, marked, yesterday }),
    ]);
    const places = new Map<string, number>();
    for (const { employeeId } of entries)
      places.set(employeeId, (places.get(employeeId) ?? 0) + 1);
    return {
      date,
      employees: rows
        .map((row, index) => {
          const projectId = entries[index]?.projectId ?? null;
          return {
            ...row,
            project:
              projectId == null
                ? null
                : {
                    id: projectId,
                    name: projects.get(projectId)?.name ?? "Deleted Project",
                  },
            places: places.get(row.employeeId) ?? 1,
          };
        })
        .sort(
          (a, b) =>
            NAMES.compare(a.name, b.name) ||
            a.employeeId.localeCompare(b.employeeId) ||
            NAMES.compare(a.project?.name ?? "", b.project?.name ?? ""),
        ),
      labourCategories,
      totals,
    };
  }

  /** A sheet's rows, one per entry in order, and its totals. */
  private async sheetRows(input: {
    workspaceId: string;
    date: CalendarDate;
    entries: readonly SheetEntry[];
    marked: readonly StoredLabourDay[];
    yesterday: readonly StoredLabourDay[];
  }): Promise<{ rows: LabourSheetRowReadModel[]; totals: LabourSheetTotals }> {
    const { workspaceId, date, entries } = input;
    const models = await this.readModels(workspaceId, input.marked);
    const keyOf = (day: { employeeId: string; projectId: string | null }) =>
      placeKey(day.employeeId, day.projectId);
    const yesterday = new Map(input.yesterday.map((day) => [keyOf(day), day]));
    const today = new Map(models.map((model) => [keyOf(model), model]));
    const [categories, roles] = await Promise.all([
      this.labourCategories.find(workspaceId, [
        ...new Set(
          entries
            .map((entry) => entry.employee?.labourCategoryId)
            .filter((id): id is string => id != null),
        ),
      ]),
      this.roles.find(workspaceId, [
        ...new Set(
          entries
            .map((entry) => entry.employee?.roleId)
            .filter((id): id is string => id != null),
        ),
      ]),
    ]);
    const weekday = weekdayOf(date);

    const rows: LabourSheetRowReadModel[] = entries.map((entry) => {
      const { employee, employeeId } = entry;
      const attendance = today.get(keyOf(entry)) ?? null;
      const before = yesterday.get(keyOf(entry));
      const weeklyHolidays = employee?.weeklyHolidays ?? [];
      const isWeeklyHoliday = weeklyHolidays.includes(weekday);
      const category =
        employee?.labourCategoryId == null
          ? undefined
          : categories.get(employee.labourCategoryId);
      const role = employee == null ? undefined : roles.get(employee.roleId);
      return {
        employeeId,
        name: employee?.name ?? attendance?.employeeName ?? "",
        employeeCode:
          employee?.employeeCode ?? attendance?.employeeCode ?? null,
        labourCategory:
          category == null ? null : { id: category.id, name: category.name },
        role: role == null ? null : { id: role.id, name: role.name },
        weeklyHolidays,
        wageType: employee?.card.wageType ?? attendance?.wageType ?? null,
        wagePerDay: employee?.card.wagePerDay ?? null,
        wagePerMonth: employee?.card.wagePerMonth ?? null,
        overtimeWagePerHour: employee?.card.overtimeWagePerHour ?? null,
        workingHoursPerDay: employee?.card.workingHours ?? null,
        canMark: entry.canMark,
        isActive: employee?.isActive ?? false,
        onProject: entry.canMark,
        isWeeklyHoliday,
        suggestedStatus: isWeeklyHoliday ? "holiday" : (before?.status ?? null),
        yesterday:
          before == null
            ? null
            : {
                status: before.status,
                isPaidLeave: before.isPaidLeave,
                shift: before.shift,
                checkIn: before.checkIn,
                checkOut: before.checkOut,
                breakMinutes: before.breakMinutes,
              },
        attendance,
      };
    });

    const totals = {
      marked: models.length,
      present: 0,
      halfDay: 0,
      absent: 0,
      onLeave: 0,
      holiday: 0,
      earned: 0,
      overtimeAmount: 0,
    };
    for (const model of models) {
      if (model.status === "present") totals.present += 1;
      else if (model.status === "half_day") totals.halfDay += 1;
      else if (model.status === "absent") totals.absent += 1;
      else if (model.status === "on_leave") totals.onLeave += 1;
      else totals.holiday += 1;
      totals.earned += model.earned;
      totals.overtimeAmount += model.overtimeAmount;
    }
    return { rows, totals };
  }

  /** Marked days of a Project, newest date first, with filters and cursors. */
  async list(params: LabourDayListParams): Promise<{
    items: LabourAttendanceDayReadModel[];
    total: number;
    hasMore: boolean;
  }> {
    if (params.from != null) assertCalendarDate(params.from, "DATE_INVALID");
    if (params.to != null) assertCalendarDate(params.to, "DATE_INVALID");
    if (
      params.from != null &&
      params.to != null &&
      daysBetween(params.from, params.to) < 0
    )
      throw new DomainError(
        "DATE_RANGE_INVALID",
        "The end date must be on or after the start date.",
      );
    if (
      params.status != null &&
      params.status !== "paid_leave" &&
      !ATTENDANCE_STATUSES.includes(params.status)
    )
      throw new DomainError("STATUS_INVALID", "Unknown attendance status.");
    await this.assertProject(params.workspaceId, params.projectId);
    const page = await this.store.list(params);
    return {
      items: await this.readModels(params.workspaceId, page.items),
      total: page.total,
      hasMore: page.hasMore,
    };
  }

  /**
   * The month grid: Employee × day codes with overtime, and totals per
   * Employee. Lists every Employee marked here that month, plus the active
   * Employees on the Project at the month's end (or today) with no marks.
   */
  async month(
    workspaceId: string,
    projectId: string,
    month: string,
  ): Promise<LabourMonthReadModel> {
    assertMonth(month);
    const { from, to } = monthOf(`${month}-01`);
    await this.assertProject(workspaceId, projectId);
    const rosterDate = await this.rosterDate(workspaceId, from, to);
    const [days, roster] = await Promise.all([
      this.store.daysBetween(workspaceId, projectId, from, to),
      rosterDate == null
        ? Promise.resolve([])
        : this.store.employeesOn(workspaceId, projectId, rosterDate),
    ]);
    return this.monthGrid({ workspaceId, projectId, month, days, roster });
  }

  /**
   * The company-wide month grid (ADR CM-0057): one row per Employee at any
   * place in `scope`. A date at two places counts once, by the better
   * status, and pays for both.
   */
  async companyMonth(
    workspaceId: string,
    scope: CompanyAttendanceScope,
    month: string,
  ): Promise<LabourMonthReadModel> {
    assertMonth(month);
    const { from, to } = monthOf(`${month}-01`);
    const rosterDate = await this.rosterDate(workspaceId, from, to);
    const [days, roster] = await Promise.all([
      this.store.companyDaysBetween(workspaceId, scope, from, to),
      rosterDate == null
        ? Promise.resolve([])
        : this.liveRoster(workspaceId, rosterDate),
    ]);
    return this.monthGrid({
      workspaceId,
      projectId: null,
      month,
      days,
      roster: roster
        .filter(({ projectIds }) =>
          (projectIds.length === 0 ? [null] : projectIds).some((id) =>
            inScope(scope, id),
          ),
        )
        .map(({ employee }) => employee),
    });
  }

  /** The day a month's unmarked Employees are read on: its end, or today. */
  private async rosterDate(
    workspaceId: string,
    from: CalendarDate,
    to: CalendarDate,
  ): Promise<CalendarDate | null> {
    const today = await this.store.today(workspaceId);
    const date = daysBetween(today, to) > 0 ? today : to;
    return daysBetween(from, date) >= 0 ? date : null;
  }

  private async monthGrid(input: {
    workspaceId: string;
    projectId: string | null;
    month: string;
    days: readonly StoredLabourDay[];
    roster: readonly AttendanceEmployee[];
  }): Promise<LabourMonthReadModel> {
    const { workspaceId, projectId, month, days, roster } = input;
    const { from, to } = monthOf(`${month}-01`);
    const names = await this.store.employeeNames(workspaceId, [
      ...days.map((day) => day.employeeId),
      ...roster.map((employee) => employee.id),
    ]);

    type Totals = LabourMonthTotals & { hundredths?: number };
    const rows = new Map<
      string,
      Omit<LabourMonthReadModel["employees"][number], "totals"> & {
        totals: Totals;
      }
    >();
    const ensure = (employeeId: string) => {
      const found = rows.get(employeeId);
      if (found != null) return found;
      const created = {
        employeeId,
        name: names.get(employeeId)?.name ?? "",
        employeeCode: names.get(employeeId)?.employeeCode ?? null,
        days: [],
        totals: emptyTotals() as Totals,
      };
      rows.set(employeeId, created);
      return created;
    };
    for (const employee of roster) ensure(employee.id);
    const totals: Totals = emptyTotals();
    const counts = new Map<
      CalendarDate,
      { date: CalendarDate; present: number; halfDay: number; marked: number }
    >();
    const dates = new Map<string, StoredLabourDay[]>();
    for (const day of days) {
      const key = `${day.employeeId}:${day.date}`;
      const same = dates.get(key);
      if (same == null) dates.set(key, [day]);
      else same.push(day);
    }
    for (const same of dates.values()) {
      const day = same.reduce(betterDay);
      const row = ensure(day.employeeId);
      row.days.push({
        date: day.date,
        attendanceId: day.id,
        code: codeOf(day),
        status: day.status,
        isPaidLeave: day.isPaidLeave,
        overtimeHours: formatHundredths(
          same.reduce((sum, item) => sum + overtimeHundredths(item), 0),
        ),
        earned: same.reduce((sum, item) => sum + item.earned, 0),
        overtimeAmount: same.reduce(
          (sum, item) => sum + overtimeAmountOf(item),
          0,
        ),
      });
      addDate(row.totals, day, same);
      addDate(totals, day, same);
      const count = counts.get(day.date) ?? {
        date: day.date,
        present: 0,
        halfDay: 0,
        marked: 0,
      };
      count.marked += 1;
      if (day.status === "present") count.present += 1;
      if (day.status === "half_day") count.halfDay += 1;
      counts.set(day.date, count);
    }
    return {
      projectId,
      month,
      from,
      to,
      dates: datesBetween(from, to),
      employees: [...rows.values()]
        .map((row) => ({ ...row, totals: stripHundredths(row.totals) }))
        .sort((a, b) => NAMES.compare(a.name, b.name)),
      dayCounts: [...counts.values()].sort((a, b) =>
        a.date.localeCompare(b.date),
      ),
      totals: stripHundredths(totals),
    };
  }
}
