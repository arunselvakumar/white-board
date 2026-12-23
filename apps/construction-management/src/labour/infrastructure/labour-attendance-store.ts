import { Prisma, type PrismaClient } from "@repo/construction-db";

import { recordAudit } from "@/src/shared-kernel/audit";
import {
  assertCanCreate,
  assertCanEdit,
} from "@/src/shared-kernel/backdated-policy";
import {
  loadBackdatedActor,
  loadBackdatedPolicy,
} from "@/src/shared-kernel/backdated-policy-reader";
import {
  calendarDateFromDb,
  calendarDateToDb,
  type CalendarDate,
} from "@/src/shared-kernel/calendar-date";
import { companyToday } from "@/src/shared-kernel/company-today";
import {
  DomainError,
  conflict,
  notFound,
} from "@/src/shared-kernel/domain-error";
import { newId } from "@/src/shared-kernel/ids";
import { isUniqueViolation } from "@/src/shared-kernel/prisma-errors";

import type {
  AttendanceEmployee,
  CompanyAttendanceScope,
  LabourAttendanceActor,
  LabourAttendanceBackdatedGuard,
  LabourAttendanceStore,
  LabourDayListParams,
  LabourDayWrite,
  StoredLabourDay,
} from "../application/labour-attendance-handlers";
import { dayLedgerEntries, type PricedDay } from "../domain/labour-attendance";
import { workingHours, type Weekday } from "../domain/wages";
import {
  activeEmployeeIdsOn,
  onProjectOn,
  projectsByEmployeeOn,
} from "./labour-project-on";
import { lockLiveParties } from "./party-locks";
import { prismaLedger } from "./prisma-ledger";

const INCLUDE = {
  overtime: { orderBy: { id: "asc" } },
} as const satisfies Prisma.ConstructionLabourAttendanceInclude;

type Row = Prisma.ConstructionLabourAttendanceGetPayload<{
  include: typeof INCLUDE;
}>;

type EmployeeRow = Prisma.ConstructionLabourEmployeeGetPayload<object>;

function toStored(row: Row): StoredLabourDay {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    projectId: row.projectId,
    employeeId: row.employeeId,
    date: calendarDateFromDb(row.attendanceDate),
    status: row.status,
    isPaidLeave: row.isPaidLeave,
    shift: row.shift,
    checkIn: row.checkIn,
    checkOut: row.checkOut,
    breakMinutes: row.breakMinutes,
    workingHours: workingHours(row.workingHours.toString()),
    wageType: row.wageType,
    wageRate: row.wageRate,
    earned: row.earned,
    overtime: row.overtime.map((line) => ({
      labourCategoryId: line.labourCategoryId,
      hours: line.hours.toString(),
      ratePerHour: line.ratePerHour,
      amount: line.amount,
      fromTimes: line.fromTimes,
    })),
    fromCheckIn: row.fromCheckIn,
    timesFromCheckIn: row.timesFromCheckIn,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    createdBy: row.createdBy,
    updatedBy: row.updatedBy,
  };
}

/** An Employee row as attendance prices them. */
export function toAttendanceEmployee(row: {
  id: string;
  name: string;
  employeeCode: string | null;
  roleId: string;
  isActive?: boolean;
  labourCategoryId: string | null;
  weeklyHolidays: number[];
  wageType: EmployeeRow["wageType"];
  wagePerDay: number | null;
  wagePerMonth: number | null;
  overtimeWagePerHour: number;
  workingHoursPerDay: string | Prisma.Decimal;
}): AttendanceEmployee {
  return {
    id: row.id,
    name: row.name,
    employeeCode: row.employeeCode,
    roleId: row.roleId,
    isActive: row.isActive ?? true,
    labourCategoryId: row.labourCategoryId,
    weeklyHolidays: row.weeklyHolidays as Weekday[],
    card: {
      wageType: row.wageType,
      wagePerDay: row.wagePerDay,
      wagePerMonth: row.wagePerMonth,
      overtimeWagePerHour: row.overtimeWagePerHour,
      workingHours: workingHours(row.workingHoursPerDay.toString()),
    },
  };
}

function changed(day: Pick<PricedDay, "employeeId" | "projectId">) {
  return conflict(
    "ATTENDANCE_CHANGED",
    "Someone changed this Employee's day after you opened it. Reload to see the latest.",
    { employeeId: day.employeeId, projectId: day.projectId },
  );
}

/** What the audit log keeps of a day. */
function snapshot(day: PricedDay) {
  return {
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
    fromCheckIn: day.fromCheckIn,
    timesFromCheckIn: day.timesFromCheckIn,
  };
}

function rowData(day: PricedDay) {
  return {
    projectId: day.projectId,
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
    fromCheckIn: day.fromCheckIn,
    timesFromCheckIn: day.timesFromCheckIn,
  };
}

/**
 * Writes one day inside the caller's transaction: the row (a create, or a
 * compare-and-set on `expectedUpdatedAt`), its overtime lines, the ledger
 * reversal and reposting, and the audit event (ADR CM-0004). The caller
 * holds the Employee's share lock. 400 `EMPLOYEE_INACTIVE` for a day after
 * they left: they may have been made Inactive since the caller read them.
 * Returns the next overtime id step.
 */
export async function saveDayInTx(
  tx: Prisma.TransactionClient,
  input: {
    workspaceId: string;
    write: LabourDayWrite;
    reason: "marked" | "paid_leave";
    by: string;
    now: Date;
    /** Overtime line ids are `newId(now + step)`, so they stay in order. */
    step?: number;
  },
): Promise<number> {
  const { workspaceId, write, by, now } = input;
  const { day } = write;
  const start = now.getTime();
  let step = input.step ?? 0;
  let before: StoredLabourDay | null = null;
  const left = await tx.constructionLabourEmployee.findFirst({
    where: {
      id: day.employeeId,
      workspaceId,
      leavingDate: { lt: calendarDateToDb(day.date) },
    },
    select: { name: true },
  });
  if (left != null)
    throw new DomainError(
      "EMPLOYEE_INACTIVE",
      `${left.name} was made inactive and left before ${day.date}.`,
      { details: { employeeId: day.employeeId } },
    );
  if (write.expectedUpdatedAt == null) {
    try {
      await tx.constructionLabourAttendance.create({
        data: {
          id: write.id,
          workspaceId,
          employeeId: day.employeeId,
          attendanceDate: calendarDateToDb(day.date),
          ...rowData(day),
          createdAt: now,
          updatedAt: now,
          createdBy: by,
          updatedBy: by,
        },
      });
    } catch (error) {
      // The live-day unique index: someone marked this day meanwhile.
      if (isUniqueViolation(error)) throw changed(day);
      throw error;
    }
  } else {
    const row = await tx.constructionLabourAttendance.findFirst({
      where: { id: write.id, workspaceId, deletedAt: null },
      include: INCLUDE,
    });
    if (row == null) throw changed(day);
    before = toStored(row);
    // Compare-and-set on updatedAt: a stale save changes no row.
    const updated = await tx.constructionLabourAttendance.updateMany({
      where: {
        id: write.id,
        workspaceId,
        deletedAt: null,
        updatedAt: write.expectedUpdatedAt,
      },
      data: { ...rowData(day), updatedAt: now, updatedBy: by },
    });
    if (updated.count === 0) throw changed(day);
    await tx.constructionLabourOvertime.deleteMany({
      where: { attendanceId: write.id },
    });
  }
  if (day.overtime.length > 0)
    await tx.constructionLabourOvertime.createMany({
      data: day.overtime.map((line) => ({
        id: newId(start + step++),
        attendanceId: write.id,
        labourCategoryId: line.labourCategoryId,
        hours: line.hours,
        ratePerHour: line.ratePerHour,
        amount: line.amount,
        fromTimes: line.fromTimes,
      })),
    });
  await prismaLedger.reverseSource(
    tx,
    workspaceId,
    by,
    "employee_attendance",
    write.id,
  );
  await prismaLedger.post(tx, workspaceId, by, dayLedgerEntries(day, write.id));
  await recordAudit(tx, {
    workspaceId,
    actorUserId: by,
    action:
      input.reason === "paid_leave"
        ? "labour_attendance.paid_leave_changed"
        : before == null
          ? "labour_attendance.marked"
          : "labour_attendance.updated",
    entityType: "labour_attendance",
    entityId: write.id,
    before: before == null ? undefined : snapshot(before),
    after: snapshot(day),
    occurredAt: now,
  });
  return step;
}

/**
 * Clears one day inside the caller's transaction: tombstones the row
 * (compare-and-set on `expectedUpdatedAt`), reverses its ledger entries
 * and records the audit event. The caller holds the Employee's share lock.
 */
export async function clearDayInTx(
  tx: Prisma.TransactionClient,
  input: {
    workspaceId: string;
    day: StoredLabourDay;
    expectedUpdatedAt: Date;
    by: string;
    now: Date;
  },
): Promise<void> {
  const { workspaceId, day, by, now } = input;
  const updated = await tx.constructionLabourAttendance.updateMany({
    where: {
      id: day.id,
      workspaceId,
      deletedAt: null,
      updatedAt: input.expectedUpdatedAt,
    },
    data: {
      deletedAt: now,
      deletedBy: by,
      updatedAt: now,
      updatedBy: by,
    },
  });
  if (updated.count === 0) {
    const live = await tx.constructionLabourAttendance.count({
      where: { id: day.id, deletedAt: null },
    });
    if (live === 0)
      throw notFound("ATTENDANCE_NOT_FOUND", "This attendance was not found.");
    throw changed(day);
  }
  await prismaLedger.reverseSource(
    tx,
    workspaceId,
    by,
    "employee_attendance",
    day.id,
  );
  await recordAudit(tx, {
    workspaceId,
    actorUserId: by,
    action: "labour_attendance.cleared",
    entityType: "labour_attendance",
    entityId: day.id,
    before: snapshot(day),
    occurredAt: now,
  });
}

/**
 * The live day of an Employee on a Project (or none) and date, its row locked until
 * the transaction ends, or null.
 */
export async function lockedDayInTx(
  tx: Prisma.TransactionClient,
  input: {
    workspaceId: string;
    employeeId: string;
    /** Null: the day under no Project. */
    projectId: string | null;
    date: CalendarDate;
  },
): Promise<StoredLabourDay | null> {
  const locked = await tx.$queryRaw<{ id: string }[]>(Prisma.sql`
    SELECT id::text AS id FROM construction_labour.employee_attendance
    WHERE workspace_id = ${input.workspaceId}
      AND employee_id = ${input.employeeId}::uuid
      AND project_id IS NOT DISTINCT FROM ${input.projectId}::uuid
      AND attendance_date = ${calendarDateToDb(input.date)}
      AND deleted_at IS NULL
    FOR UPDATE`);
  const id = locked[0]?.id;
  if (id == null) return null;
  const row = await tx.constructionLabourAttendance.findFirst({
    where: { id, deletedAt: null },
    include: INCLUDE,
  });
  return row == null ? null : toStored(row);
}

/** A save may hold every Employee of the Company (ADR CM-0057). */
const SAVE_LIMITS = { timeout: 60_000 };

/**
 * Labour attendance in `construction_labour` (CM-210): one live row per
 * Employee per Project per date, and one under no Project (partial unique
 * indexes, ADR CM-0033, CM-0057),
 * overtime lines in id order, and the labour ledger in the same
 * transaction (ADR CM-0004).
 */
export class PrismaLabourAttendanceStore implements LabourAttendanceStore {
  constructor(
    private readonly db: PrismaClient,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  today(workspaceId: string): Promise<CalendarDate> {
    return companyToday(this.db, workspaceId, this.clock());
  }

  async employees(
    workspaceId: string,
    ids: readonly string[],
  ): Promise<Map<string, AttendanceEmployee>> {
    if (ids.length === 0) return new Map();
    const rows = await this.db.constructionLabourEmployee.findMany({
      where: { workspaceId, id: { in: [...new Set(ids)] }, deletedAt: null },
    });
    return new Map(rows.map((row) => [row.id, toAttendanceEmployee(row)]));
  }

  onProject(
    _workspaceId: string,
    ids: readonly string[],
    projectId: string,
    date: CalendarDate,
  ): Promise<Set<string>> {
    // Ids come from `employees`, already scoped to the Company.
    return onProjectOn(this.db, ids, projectId, date);
  }

  async employeesOn(
    workspaceId: string,
    projectId: string,
    date: CalendarDate,
  ): Promise<AttendanceEmployee[]> {
    const ids = await activeEmployeeIdsOn(
      this.db,
      workspaceId,
      projectId,
      date,
    );
    if (ids.length === 0) return [];
    const rows = await this.db.constructionLabourEmployee.findMany({
      where: { workspaceId, id: { in: ids } },
      orderBy: [{ name: "asc" }, { id: "asc" }],
    });
    return rows.map(toAttendanceEmployee);
  }

  async roster(
    workspaceId: string,
    date: CalendarDate,
  ): Promise<{ employee: AttendanceEmployee; projectIds: string[] }[]> {
    const [rows, projects] = await Promise.all([
      this.db.constructionLabourEmployee.findMany({
        where: {
          workspaceId,
          deletedAt: null,
          isActive: true,
          joiningDate: { lte: calendarDateToDb(date) },
        },
        orderBy: [{ name: "asc" }, { id: "asc" }],
      }),
      projectsByEmployeeOn(this.db, workspaceId, date),
    ]);
    return rows.map((row) => ({
      employee: toAttendanceEmployee(row),
      projectIds: projects.get(row.id) ?? [],
    }));
  }

  async daysOf(
    workspaceId: string,
    employeeIds: readonly string[],
    projectId: string | null,
    date: CalendarDate,
  ): Promise<StoredLabourDay[]> {
    if (employeeIds.length === 0) return [];
    const rows = await this.db.constructionLabourAttendance.findMany({
      where: {
        workspaceId,
        projectId,
        employeeId: { in: [...new Set(employeeIds)] },
        attendanceDate: calendarDateToDb(date),
        deletedAt: null,
      },
      include: INCLUDE,
    });
    return rows.map(toStored);
  }

  async findById(
    workspaceId: string,
    id: string,
  ): Promise<StoredLabourDay | null> {
    const row = await this.db.constructionLabourAttendance.findFirst({
      where: { id, workspaceId, deletedAt: null },
      include: INCLUDE,
    });
    return row == null ? null : toStored(row);
  }

  async daysBetween(
    workspaceId: string,
    projectId: string,
    from: CalendarDate,
    to: CalendarDate,
  ): Promise<StoredLabourDay[]> {
    const rows = await this.db.constructionLabourAttendance.findMany({
      where: {
        workspaceId,
        projectId,
        deletedAt: null,
        attendanceDate: {
          gte: calendarDateToDb(from),
          lte: calendarDateToDb(to),
        },
      },
      include: INCLUDE,
      orderBy: [{ attendanceDate: "asc" }, { id: "asc" }],
    });
    return rows.map(toStored);
  }

  async companyDaysBetween(
    workspaceId: string,
    scope: CompanyAttendanceScope,
    from: CalendarDate,
    to: CalendarDate,
  ): Promise<StoredLabourDay[]> {
    const rows = await this.db.constructionLabourAttendance.findMany({
      where: {
        workspaceId,
        deletedAt: null,
        attendanceDate: {
          gte: calendarDateToDb(from),
          lte: calendarDateToDb(to),
        },
        OR: [
          scope.projectIds == null
            ? { projectId: { not: null } }
            : { projectId: { in: [...scope.projectIds] } },
          ...(scope.noProject ? [{ projectId: null }] : []),
        ],
      },
      include: INCLUDE,
      orderBy: [{ attendanceDate: "asc" }, { id: "asc" }],
    });
    return rows.map(toStored);
  }

  async list(
    params: LabourDayListParams,
  ): Promise<{ items: StoredLabourDay[]; total: number; hasMore: boolean }> {
    const filters: Prisma.ConstructionLabourAttendanceWhereInput[] = [
      {
        workspaceId: params.workspaceId,
        projectId: params.projectId,
        deletedAt: null,
      },
    ];
    if (params.from != null)
      filters.push({ attendanceDate: { gte: calendarDateToDb(params.from) } });
    if (params.to != null)
      filters.push({ attendanceDate: { lte: calendarDateToDb(params.to) } });
    if (params.employeeId != null)
      filters.push({ employeeId: params.employeeId });
    if (params.status === "paid_leave")
      filters.push({ status: "on_leave", isPaidLeave: true });
    else if (params.status != null) filters.push({ status: params.status });

    // Newest date first, then id; `after` pages to older days.
    const backwards = params.before != null;
    const cursor = params.after ?? params.before;
    const page = await this.db.constructionLabourAttendance.findMany({
      where: {
        AND:
          cursor == null
            ? filters
            : [
                ...filters,
                {
                  OR: backwards
                    ? [
                        { attendanceDate: { gt: cursor.createdAt } },
                        {
                          attendanceDate: cursor.createdAt,
                          id: { gt: cursor.id },
                        },
                      ]
                    : [
                        { attendanceDate: { lt: cursor.createdAt } },
                        {
                          attendanceDate: cursor.createdAt,
                          id: { lt: cursor.id },
                        },
                      ],
                },
              ],
      },
      include: INCLUDE,
      orderBy: backwards
        ? [{ attendanceDate: "asc" }, { id: "asc" }]
        : [{ attendanceDate: "desc" }, { id: "desc" }],
      take: params.limit + 1,
    });
    const hasMore = page.length > params.limit;
    const rows = page.slice(0, params.limit);
    if (backwards) rows.reverse();
    const total = await this.db.constructionLabourAttendance.count({
      where: { AND: filters },
    });
    return { items: rows.map(toStored), total, hasMore };
  }

  async save(
    input: Parameters<LabourAttendanceStore["save"]>[0],
  ): Promise<void> {
    const { workspaceId } = input;
    await this.db.$transaction(async (tx) => {
      // An Employee deleted meanwhile is refused; a delete waits for this.
      await lockLiveParties(
        tx,
        workspaceId,
        "employee",
        input.writes.map((write) => write.day.employeeId),
        "share",
      );
      let step = 0;
      for (const write of input.writes)
        step = await saveDayInTx(tx, {
          workspaceId,
          write,
          reason: input.reason,
          by: input.by,
          now: input.now,
          step,
        });
    }, SAVE_LIMITS);
  }

  async clear(
    input: Parameters<LabourAttendanceStore["clear"]>[0],
  ): Promise<void> {
    const { workspaceId } = input;
    await this.db.$transaction(async (tx) => {
      await lockLiveParties(
        tx,
        workspaceId,
        "employee",
        input.days.map(({ day }) => day.employeeId),
        "share",
      );
      for (const { day, expectedUpdatedAt } of input.days)
        await clearDayInTx(tx, {
          workspaceId,
          day,
          expectedUpdatedAt,
          by: input.by,
          now: input.now,
        });
    }, SAVE_LIMITS);
  }

  async employeeNames(
    workspaceId: string,
    ids: readonly string[],
  ): Promise<Map<string, { name: string; employeeCode: string | null }>> {
    if (ids.length === 0) return new Map();
    const rows = await this.db.constructionLabourEmployee.findMany({
      where: { workspaceId, id: { in: [...new Set(ids)] } },
      select: { id: true, name: true, employeeCode: true },
    });
    return new Map(
      rows.map((row) => [
        row.id,
        { name: row.name, employeeCode: row.employeeCode },
      ]),
    );
  }

  async categoryOptions(
    workspaceId: string,
  ): Promise<{ id: string; name: string }[]> {
    return this.db.constructionMastersLabourCategory.findMany({
      where: { workspaceId, deletedAt: null, disabledAt: null },
      select: { id: true, name: true },
      orderBy: [{ name: "asc" }, { id: "asc" }],
    });
  }
}

/** The kernel's back-dated entry policy for `labour_attendance`. */
export class PrismaLabourAttendanceBackdatedGuard implements LabourAttendanceBackdatedGuard {
  constructor(
    private readonly db: PrismaClient,
    private readonly today: (workspaceId: string) => Promise<CalendarDate>,
  ) {}

  async assert(
    action: "create" | "edit",
    actor: LabourAttendanceActor,
    date: CalendarDate,
  ): Promise<void> {
    const [policy, who, today] = await Promise.all([
      loadBackdatedPolicy(this.db, actor.workspaceId),
      loadBackdatedActor(this.db, actor),
      this.today(actor.workspaceId),
    ]);
    if (action === "create")
      assertCanCreate(policy, "labour_attendance", date, who, today);
    else assertCanEdit(policy, "labour_attendance", date, who, today);
  }
}
