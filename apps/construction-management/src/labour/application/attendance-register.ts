import { heldRoleIds } from "@/src/shared-kernel/access";
import {
  assertCalendarDate,
  daysBetween,
  type CalendarDate,
} from "@/src/shared-kernel/calendar-date";
import { DomainError } from "@/src/shared-kernel/domain-error";

import {
  dayEnds,
  placeNameAt,
  type DeviceFix,
  type LiveEntry,
  type SiteFence,
} from "../domain/check-in";
import { spanMinutes, type AttendanceStatus } from "../domain/wages";
import type { ProjectDirectory, RoleDirectory } from "./directories";
import {
  MAX_RANGE_DAYS,
  type CompanyAttendanceScope,
  type CompanySheetReadModel,
} from "./labour-attendance-handlers";

/**
 * The attendance list on HRMS → Attendance → All Employees (ADR CM-0058):
 * who came when, for how long and where it was recorded. Read only, and
 * without amounts.
 */

type Ref = { id: string; name: string };

/** An Employee as the list names and filters them, deleted ones too. */
export type RegisterPerson = {
  id: string;
  name: string;
  employeeCode: string | null;
  /** Their main Role, which the list shows. */
  roleId: string;
  /** Roles held besides it (ADR CM-0070): their Departments find them too. */
  additionalRoleIds: readonly string[];
  deleted: boolean;
};

/** A live attendance day, without its wages. */
export type RegisterDay = {
  id: string;
  employeeId: string;
  projectId: string | null;
  date: CalendarDate;
  status: AttendanceStatus;
  isPaidLeave: boolean;
  checkIn: string | null;
  checkOut: string | null;
  breakMinutes: number | null;
  /** Decimal hours. */
  overtimeHours: string;
};

/** A live check-in entry of an Employee. */
export type RegisterEntry = LiveEntry & {
  employeeId: string;
  projectId: string | null;
  hasPhoto: boolean;
  location: DeviceFix | null;
  fence: { outsideFence: boolean; metresOutside: number } | null;
};

export type RegisterDayParams = {
  workspaceId: string;
  scope: CompanyAttendanceScope;
  from: CalendarDate;
  to: CalendarDate;
  status?: AttendanceStatus;
  /** Only these Employees; none matches nothing. */
  employeeIds?: readonly string[];
  /** Null for every day; otherwise at most this many. */
  limit: number | null;
  /** The last day already listed. */
  after?: string;
};

export type AttendanceRegisterStore = {
  people(workspaceId: string): Promise<RegisterPerson[]>;
  /** Live days, newest date first, then by the Employee's name. */
  days(
    params: RegisterDayParams,
  ): Promise<{ items: RegisterDay[]; total: number; hasMore: boolean }>;
  /** These Employees' live entries of the dates, oldest first. */
  entries(
    workspaceId: string,
    employeeIds: readonly string[],
    from: CalendarDate,
    to: CalendarDate,
  ): Promise<RegisterEntry[]>;
  /** The Company's Branches and Sites; `projectId` set for a Site. */
  places(
    workspaceId: string,
  ): Promise<(SiteFence & { projectId: string | null })[]>;
};

/** Days with no status are listed for a single date only. */
export type RegisterStatus = AttendanceStatus | "not_marked";

export type RegisterFilter = {
  from: string;
  to: string;
  status?: RegisterStatus;
  /** "none": their Role is under no Department. */
  departmentId?: string;
  /** "none": no Project. */
  projectId?: string;
  /** Part of the name or the Employee Id. */
  q?: string;
};

/** Where a day's Check In or Check Out was recorded, with a photo. */
export type RegisterRecord = {
  entryId: string;
  at: Date;
  hasPhoto: boolean;
  location: DeviceFix | null;
  fence: "inside" | "outside" | null;
  metresOutside: number | null;
  /** The Branch or Site it was taken at, when inside one. */
  place: string | null;
};

export type RegisterRow = {
  employeeId: string;
  name: string;
  employeeCode: string | null;
  role: Ref | null;
  department: Ref | null;
  project: Ref | null;
  /** Rows the Employee has that day (a day at two Projects is two). */
  places: number;
  date: CalendarDate;
  /** Null: not marked yet. */
  status: AttendanceStatus | null;
  isPaidLeave: boolean;
  isWeeklyHoliday: boolean;
  checkIn: string | null;
  checkOut: string | null;
  breakMinutes: number | null;
  /** In to Out, the break included; null without both. */
  minutes: number | null;
  overtimeHours: string;
  recorded: { checkIn: RegisterRecord | null; checkOut: RegisterRecord | null };
};

export type RegisterPage = {
  from: CalendarDate;
  to: CalendarDate;
  items: RegisterRow[];
  total: number;
  nextCursor: string | null;
  /** The Departments Employees are in, for the filter, by name. */
  departments: Ref[];
};

type Listed = Omit<
  RegisterRow,
  "name" | "employeeCode" | "role" | "department" | "recorded" | "minutes"
>;

const NONE = "none";

const NAMES = new Intl.Collator("en", { sensitivity: "base", numeric: true });

function rowKey(row: {
  employeeId: string;
  projectId: string | null;
  date: CalendarDate;
}): string {
  return `${row.employeeId}|${row.projectId ?? NONE}|${row.date}`;
}

/** The scope narrowed to one Project or to none; asking outside it lists nothing. */
function narrowed(
  scope: CompanyAttendanceScope,
  projectId: string | undefined,
): CompanyAttendanceScope {
  if (projectId == null) return scope;
  if (projectId === NONE) return { projectIds: [], noProject: scope.noProject };
  const open = scope.projectIds == null || scope.projectIds.includes(projectId);
  return { projectIds: open ? [projectId] : [], noProject: false };
}

export class AttendanceRegisterHandlers {
  constructor(
    /** One date's rows, marked or not: the marking sheet's own read. */
    private readonly sheets: {
      companySheet(
        workspaceId: string,
        scope: CompanyAttendanceScope,
        date: string,
      ): Promise<CompanySheetReadModel>;
    },
    private readonly store: AttendanceRegisterStore,
    private readonly projects: ProjectDirectory,
    private readonly roles: RoleDirectory,
  ) {}

  /**
   * One date lists every Employee in `scope`, marked or not, by name. A
   * longer range lists the days that are marked, newest first, `limit` at a
   * time.
   */
  async list(
    workspaceId: string,
    scope: CompanyAttendanceScope,
    filter: RegisterFilter,
    page: { limit: number | null; after?: string },
  ): Promise<RegisterPage> {
    const { from, to } = rangeOf(filter);
    const people = await this.store.people(workspaceId);
    const roles = await this.roles.find(workspaceId, [
      ...new Set(people.flatMap(heldRoleIds)),
    ]);
    const byId = new Map(people.map((person) => [person.id, person]));
    const departmentOf = (employeeId: string) =>
      roles.get(byId.get(employeeId)?.roleId ?? "")?.department ?? null;
    /** The Departments of all their Roles; `null` for a Role under none. */
    const departmentsOf = (person: RegisterPerson) =>
      heldRoleIds(person).map((id) => roles.get(id)?.department ?? null);

    const q = filter.q?.trim().toLowerCase() ?? "";
    const matches = (person: RegisterPerson) =>
      (q === "" ||
        person.name.toLowerCase().includes(q) ||
        (person.employeeCode ?? "").toLowerCase().includes(q)) &&
      (filter.departmentId == null ||
        departmentsOf(person).some(
          (department) => (department?.id ?? NONE) === filter.departmentId,
        ));
    const matched =
      q === "" && filter.departmentId == null
        ? null
        : new Set(people.filter(matches).map((person) => person.id));

    const listed =
      from === to
        ? await this.oneDay(workspaceId, scope, from, filter, matched)
        : await this.days(
            workspaceId,
            { ...page, from, to, scope: narrowed(scope, filter.projectId) },
            filter.status,
            matched,
          );
    const recorded = await this.records(workspaceId, scope, listed.rows);
    const departments = new Map(
      people.flatMap((person) => {
        if (person.deleted) return [];
        return departmentsOf(person).flatMap((department) =>
          department == null ? [] : [[department.id, department] as const],
        );
      }),
    );
    return {
      from,
      to,
      items: listed.rows.map((row) => {
        const person = byId.get(row.employeeId);
        const role = roles.get(person?.roleId ?? "");
        return {
          ...row,
          name: person?.name ?? "",
          employeeCode: person?.employeeCode ?? null,
          role: role == null ? null : { id: role.id, name: role.name },
          department: departmentOf(row.employeeId),
          minutes:
            row.checkIn == null || row.checkOut == null
              ? null
              : spanMinutes(row.checkIn, row.checkOut),
          recorded: recorded.get(
            rowKey({ ...row, projectId: row.project?.id ?? null }),
          ) ?? { checkIn: null, checkOut: null },
        };
      }),
      total: listed.total,
      nextCursor: listed.nextCursor,
      departments: [...departments.values()].sort((a, b) =>
        NAMES.compare(a.name, b.name),
      ),
    };
  }

  private async oneDay(
    workspaceId: string,
    scope: CompanyAttendanceScope,
    date: CalendarDate,
    filter: RegisterFilter,
    matched: ReadonlySet<string> | null,
  ): Promise<{ rows: Listed[]; total: number; nextCursor: null }> {
    // The whole scope, so `places` counts every Project of the Employee.
    const sheet = await this.sheets.companySheet(workspaceId, scope, date);
    const rows = sheet.employees
      .filter(
        (row) =>
          (matched == null || matched.has(row.employeeId)) &&
          (filter.projectId == null ||
            (row.project?.id ?? NONE) === filter.projectId) &&
          (filter.status == null ||
            (row.attendance?.status ?? "not_marked") === filter.status),
      )
      .map((row): Listed => {
        const day = row.attendance;
        return {
          employeeId: row.employeeId,
          project: row.project,
          places: row.places,
          date,
          status: day?.status ?? null,
          isPaidLeave: day?.isPaidLeave ?? false,
          isWeeklyHoliday: row.isWeeklyHoliday,
          checkIn: day?.checkIn ?? null,
          checkOut: day?.checkOut ?? null,
          breakMinutes: day?.breakMinutes ?? null,
          overtimeHours: day?.overtimeHours ?? "0",
        };
      });
    return { rows, total: rows.length, nextCursor: null };
  }

  private async days(
    workspaceId: string,
    page: Omit<RegisterDayParams, "workspaceId" | "status" | "employeeIds">,
    status: RegisterStatus | undefined,
    matched: ReadonlySet<string> | null,
  ): Promise<{ rows: Listed[]; total: number; nextCursor: string | null }> {
    if (status === "not_marked" || matched?.size === 0)
      return { rows: [], total: 0, nextCursor: null };
    const found = await this.store.days({
      ...page,
      workspaceId,
      status,
      employeeIds: matched == null ? undefined : [...matched],
    });
    const projects = await this.projects.find(workspaceId, [
      ...new Set(found.items.flatMap((day) => day.projectId ?? [])),
    ]);
    return {
      rows: found.items.map((day): Listed => ({
        employeeId: day.employeeId,
        project:
          day.projectId == null
            ? null
            : {
                id: day.projectId,
                name: projects.get(day.projectId)?.name ?? "Deleted Project",
              },
        places: 1,
        date: day.date,
        status: day.status,
        isPaidLeave: day.isPaidLeave,
        isWeeklyHoliday: false,
        checkIn: day.checkIn,
        checkOut: day.checkOut,
        breakMinutes: day.breakMinutes,
        overtimeHours: day.overtimeHours,
      })),
      total: found.total,
      nextCursor: found.hasMore ? (found.items.at(-1)?.id ?? null) : null,
    };
  }

  /** Each row's first Check In and last Check Out, by `rowKey`. */
  private async records(
    workspaceId: string,
    scope: CompanyAttendanceScope,
    rows: readonly Listed[],
  ): Promise<Map<string, RegisterRow["recorded"]>> {
    const dates = rows.map((row) => row.date).sort();
    const [first] = dates;
    const last = dates.at(-1);
    if (first == null || last == null) return new Map();
    const [entries, places] = await Promise.all([
      this.store.entries(
        workspaceId,
        [...new Set(rows.map((row) => row.employeeId))],
        first,
        last,
      ),
      this.store.places(workspaceId),
    ]);
    // A Site names its Project: only those the viewer may open.
    const named = places.filter(
      (place) =>
        place.projectId == null ||
        scope.projectIds == null ||
        scope.projectIds.includes(place.projectId),
    );
    const groups = new Map<string, RegisterEntry[]>();
    for (const entry of entries) {
      const key = rowKey({ ...entry, date: entry.attendanceDate });
      const group = groups.get(key);
      if (group == null) groups.set(key, [entry]);
      else group.push(entry);
    }
    const record = (entry: RegisterEntry | null): RegisterRecord | null =>
      entry == null
        ? null
        : {
            entryId: entry.id,
            at: entry.occurredAt,
            hasPhoto: entry.hasPhoto,
            location: entry.location,
            fence:
              entry.fence == null
                ? null
                : entry.fence.outsideFence
                  ? "outside"
                  : "inside",
            metresOutside: entry.fence?.metresOutside ?? null,
            place: placeNameAt(entry.location, named),
          };
    return new Map(
      [...groups].map(([key, group]) => {
        const ends = dayEnds(group);
        return [
          key,
          { checkIn: record(ends.checkIn), checkOut: record(ends.checkOut) },
        ];
      }),
    );
  }
}

function rangeOf(filter: Pick<RegisterFilter, "from" | "to">): {
  from: CalendarDate;
  to: CalendarDate;
} {
  const from = assertCalendarDate(filter.from, "DATE_INVALID");
  const to = assertCalendarDate(filter.to, "DATE_INVALID");
  const days = daysBetween(from, to);
  if (days < 0)
    throw new DomainError(
      "DATE_RANGE_INVALID",
      "The end date must be on or after the start date.",
      { details: { field: "to" } },
    );
  if (days >= MAX_RANGE_DAYS)
    throw new DomainError(
      "DATE_RANGE_TOO_LONG",
      `Choose at most ${String(MAX_RANGE_DAYS)} days.`,
      { details: { field: "from" } },
    );
  return { from, to };
}
