import { prisma, type Prisma, type PrismaClient } from "@repo/construction-db";

import {
  calendarDateFromDb,
  calendarDateToDb,
  type CalendarDate,
} from "@/src/shared-kernel/calendar-date";

import {
  AttendanceRegisterHandlers,
  type AttendanceRegisterStore,
  type RegisterDay,
  type RegisterDayParams,
  type RegisterEntry,
  type RegisterPerson,
} from "../application/attendance-register";
import { formatHundredths } from "../application/labour-attendance-handlers";
import { hoursInHundredths } from "../domain/wages";
import { createLabourAttendanceHandlers } from "./labour-attendance-factory";
import { toEntry } from "./prisma-check-in-store";
import { PrismaDirectories } from "./prisma-directories";

/** The reads behind the attendance list (ADR CM-0058). */
export class PrismaAttendanceRegisterStore implements AttendanceRegisterStore {
  constructor(private readonly db: PrismaClient) {}

  async people(workspaceId: string): Promise<RegisterPerson[]> {
    const rows = await this.db.constructionLabourEmployee.findMany({
      where: { workspaceId },
      select: {
        id: true,
        name: true,
        employeeCode: true,
        roleId: true,
        additionalRoleIds: true,
        deletedAt: true,
      },
    });
    return rows.map(({ deletedAt, ...row }) => ({
      ...row,
      deleted: deletedAt != null,
    }));
  }

  async days(
    params: RegisterDayParams,
  ): Promise<{ items: RegisterDay[]; total: number; hasMore: boolean }> {
    const { scope, limit } = params;
    const where: Prisma.ConstructionLabourAttendanceWhereInput = {
      workspaceId: params.workspaceId,
      deletedAt: null,
      attendanceDate: {
        gte: calendarDateToDb(params.from),
        lte: calendarDateToDb(params.to),
      },
      OR: [
        scope.projectIds == null
          ? { projectId: { not: null } }
          : { projectId: { in: [...scope.projectIds] } },
        ...(scope.noProject ? [{ projectId: null }] : []),
      ],
      ...(params.status == null ? {} : { status: params.status }),
      ...(params.employeeIds == null
        ? {}
        : { employeeId: { in: [...params.employeeIds] } }),
    };
    const [rows, total] = await Promise.all([
      this.db.constructionLabourAttendance.findMany({
        where,
        include: { overtime: { select: { hours: true } } },
        orderBy: [
          { attendanceDate: "desc" },
          { employee: { name: "asc" } },
          { id: "asc" },
        ],
        ...(params.after == null
          ? {}
          : { cursor: { id: params.after }, skip: 1 }),
        ...(limit == null ? {} : { take: limit + 1 }),
      }),
      this.db.constructionLabourAttendance.count({ where }),
    ]);
    return {
      items: (limit == null ? rows : rows.slice(0, limit)).map((row) => ({
        id: row.id,
        employeeId: row.employeeId,
        projectId: row.projectId,
        date: calendarDateFromDb(row.attendanceDate),
        status: row.status,
        isPaidLeave: row.isPaidLeave,
        checkIn: row.checkIn,
        checkOut: row.checkOut,
        breakMinutes: row.breakMinutes,
        overtimeHours: formatHundredths(
          row.overtime.reduce(
            (sum, line) => sum + hoursInHundredths(line.hours.toString()),
            0,
          ),
        ),
      })),
      total,
      hasMore: limit != null && rows.length > limit,
    };
  }

  async entries(
    workspaceId: string,
    employeeIds: readonly string[],
    from: CalendarDate,
    to: CalendarDate,
  ): Promise<RegisterEntry[]> {
    const rows = await this.db.constructionLabourCheckInEvent.findMany({
      where: {
        workspaceId,
        personKind: "employee",
        personId: { in: [...employeeIds] },
        attendanceDate: {
          gte: calendarDateToDb(from),
          lte: calendarDateToDb(to),
        },
        voidedAt: null,
      },
      orderBy: [{ occurredAt: "asc" }, { id: "asc" }],
    });
    return rows.map((row) => {
      const entry = toEntry(row);
      return {
        id: entry.id,
        action: entry.action,
        occurredAt: entry.occurredAt,
        attendanceDate: entry.attendanceDate,
        employeeId: entry.personId,
        projectId: entry.projectId,
        hasPhoto: entry.photoKey != null,
        location: entry.location,
        fence: entry.fence,
      };
    });
  }

  /** A plain read of HRMS Branches & Sites (ADR CM-0012). */
  async places(workspaceId: string) {
    const rows = await this.db.constructionHrmsBranch.findMany({
      where: { workspaceId, deletedAt: null },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: {
        name: true,
        projectId: true,
        latitude: true,
        longitude: true,
        radiusMetres: true,
      },
    });
    return rows.map((row) => ({
      ...row,
      latitude: Number(row.latitude.toString()),
      longitude: Number(row.longitude.toString()),
    }));
  }
}

/** The attendance list over Prisma (ADR CM-0058). */
export function createAttendanceRegisterHandlers(deps?: {
  prisma?: PrismaClient;
}): AttendanceRegisterHandlers {
  const db = deps?.prisma ?? prisma;
  const directories = new PrismaDirectories(db);
  return new AttendanceRegisterHandlers(
    createLabourAttendanceHandlers({ prisma: db }),
    new PrismaAttendanceRegisterStore(db),
    directories.projects,
    directories.roles,
  );
}
