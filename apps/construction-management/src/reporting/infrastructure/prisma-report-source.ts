import type { PrismaClient } from "@repo/construction-db";

import {
  calendarDateFromDb,
  calendarDateToDb,
} from "@/src/shared-kernel/calendar-date";
import { notFound } from "@/src/shared-kernel/domain-error";

import type { ProjectLookup, ReportSource } from "../application/ports";
import {
  hundredthsOf,
  type ReportEmployee,
  type ReportLabourDay,
} from "../domain/labour-days";
import type { ReportProjectLabourDay } from "../domain/central-labour-attendance-report";
import type { ReportLedgerEntry } from "../domain/ledger-summary";
import type { DateRange } from "../domain/report-period";
// Site work reports (CM-605, CM-608).
import { prismaSiteWorkReportSource } from "./prisma-site-work-report-source";

/**
 * The reports' reads of other contexts' tables (labour, masters, projects,
 * organization). Reporting is a read model: it reads rows by Company and
 * id, never imports those contexts' code, and never writes to them.
 */
export function prismaProjectLookup(db: PrismaClient): ProjectLookup {
  return {
    async exists(workspaceId, projectId) {
      const found = await db.constructionProjectsProject.count({
        where: { id: projectId, workspaceId, deletedAt: null },
      });
      return found > 0;
    },
  };
}

/** Project names by id (Downloads, CM-901); deleted Projects keep theirs. */
export function prismaProjectNames(db: PrismaClient) {
  return {
    async names(
      workspaceId: string,
      ids: readonly string[],
    ): Promise<Map<string, string>> {
      const wanted = [...new Set(ids)];
      if (wanted.length === 0) return new Map();
      const rows = await db.constructionProjectsProject.findMany({
        where: { workspaceId, id: { in: wanted } },
        select: { id: true, name: true },
      });
      return new Map(rows.map((row) => [row.id, row.name]));
    },
  };
}

export function prismaReportSource(db: PrismaClient): ReportSource {
  function between({ from, to }: DateRange) {
    return { gte: calendarDateToDb(from), lte: calendarDateToDb(to) };
  }

  /** Names of Labour Categories or Roles (organization) by id, deleted ones too. */
  async function namesOf(
    model: "category" | "role",
    workspaceId: string,
    ids: Iterable<string | null>,
  ): Promise<Map<string, string>> {
    const wanted = [...new Set(ids)].filter((id): id is string => id != null);
    if (wanted.length === 0) return new Map();
    const where = { workspaceId, id: { in: wanted } };
    const select = { id: true, name: true };
    const rows =
      model === "category"
        ? await db.constructionMastersLabourCategory.findMany({ where, select })
        : await db.constructionOrganizationRole.findMany({ where, select });
    return new Map(rows.map((row) => [row.id, row.name]));
  }

  /**
   * The requester's Team Member name in the Company (a member who left
   * keeps theirs), else their account name; null when neither is known.
   */
  async function requesterName(
    workspaceId: string,
    userId: string,
  ): Promise<string | null> {
    const member = await db.constructionOrganizationTeamMember.findFirst({
      where: { workspaceId, userId },
      orderBy: { createdAt: "desc" },
      select: { name: true },
    });
    if (member != null && member.name.trim() !== "") return member.name;
    const user = await db.identityUser.findFirst({
      where: { id: userId },
      select: { name: true },
    });
    return user == null || user.name.trim() === "" ? null : user.name;
  }

  async function employeesOf(
    workspaceId: string,
    ids: Iterable<string>,
  ): Promise<ReportEmployee[]> {
    const wanted = [...new Set(ids)];
    if (wanted.length === 0) return [];
    const rows = await db.constructionLabourEmployee.findMany({
      where: { workspaceId, id: { in: wanted } },
    });
    const [categories, roles] = await Promise.all([
      namesOf(
        "category",
        workspaceId,
        rows.map((row) => row.labourCategoryId),
      ),
      namesOf(
        "role",
        workspaceId,
        rows.map((row) => row.roleId),
      ),
    ]);
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      employeeCode: row.employeeCode,
      fatherName: row.fatherName,
      category:
        row.labourCategoryId == null
          ? null
          : (categories.get(row.labourCategoryId) ?? null),
      role: roles.get(row.roleId) ?? null,
      gender: row.gender,
      wageType: row.wageType,
      wageRate:
        (row.wageType === "daily" ? row.wagePerDay : row.wagePerMonth) ?? 0,
    }));
  }

  async function labourDays(
    workspaceId: string,
    projectId: string,
    range: DateRange,
  ): Promise<ReportLabourDay[]> {
    return markedDays(workspaceId, [projectId], range);
  }

  /**
   * Days marked in the Projects in the range and, when asked, those marked
   * under no Project (ADR CM-0057).
   */
  async function markedDays(
    workspaceId: string,
    projectIds: string[],
    range: DateRange,
    noProject = false,
  ): Promise<ReportProjectLabourDay[]> {
    if (projectIds.length === 0 && !noProject) return [];
    const rows = await db.constructionLabourAttendance.findMany({
      where: {
        workspaceId,
        OR: [
          { projectId: { in: projectIds } },
          ...(noProject ? [{ projectId: null }] : []),
        ],
        deletedAt: null,
        attendanceDate: between(range),
      },
      include: { overtime: { select: { hours: true, amount: true } } },
      orderBy: [{ attendanceDate: "asc" }],
    });
    return rows.map((row) => ({
      projectId: row.projectId,
      employeeId: row.employeeId,
      date: calendarDateFromDb(row.attendanceDate),
      status: row.status,
      isPaidLeave: row.isPaidLeave,
      shift: row.shift,
      checkIn: row.checkIn,
      checkOut: row.checkOut,
      breakMinutes: row.breakMinutes,
      overtimeHundredths: row.overtime.reduce(
        (sum, line) => sum + hundredthsOf(line.hours.toString()),
        0,
      ),
      wageType: row.wageType,
      wageRate: row.wageRate,
      earned: row.earned,
      overtimeAmount: row.overtime.reduce((sum, line) => sum + line.amount, 0),
    }));
  }

  function toEntry(row: {
    partyId: string;
    kind: ReportLedgerEntry["kind"];
    amount: number;
    entryDate: Date;
  }): ReportLedgerEntry {
    return {
      partyId: row.partyId,
      kind: row.kind,
      amount: row.amount,
      entryDate: calendarDateFromDb(row.entryDate),
    };
  }

  async function currentEmployeeIds(
    workspaceId: string,
    projectId: string,
    joinedBy?: DateRange["to"],
  ): Promise<string[]> {
    const rows = await db.constructionLabourEmployee.findMany({
      where: {
        workspaceId,
        projects: { some: { projectId } },
        deletedAt: null,
        ...(joinedBy == null
          ? {}
          : {
              isActive: true,
              joiningDate: { lte: calendarDateToDb(joinedBy) },
            }),
      },
      select: { id: true },
    });
    return rows.map((row) => row.id);
  }

  return {
    // Site work reports (CM-605, CM-608).
    ...prismaSiteWorkReportSource(db),

    async header(workspaceId, projectId, requestedBy) {
      const profile = await db.constructionOrganizationCompanyProfile.findFirst(
        { where: { workspaceId } },
      );
      let project: {
        name: string;
        address: string | null;
        logoKey: string | null;
        useLogoInReports: boolean;
      } | null = null;
      if (projectId != null) {
        project = await db.constructionProjectsProject.findFirst({
          where: { id: projectId, workspaceId, deletedAt: null },
          select: {
            name: true,
            address: true,
            logoKey: true,
            useLogoInReports: true,
          },
        });
        if (project == null)
          throw notFound("PROJECT_NOT_FOUND", "There is no such Project.");
      }
      const logoKey =
        project?.useLogoInReports === true && project.logoKey != null
          ? project.logoKey
          : (profile?.logoKey ?? null);
      return {
        companyName: profile?.name ?? "",
        timezone: profile?.timezone ?? "Asia/Kolkata",
        currency: profile?.currency ?? "INR",
        project:
          project == null
            ? null
            : { name: project.name, address: project.address },
        logo: logoKey == null ? null : { key: logoKey, contentType: "image/*" },
        requesterName:
          requestedBy == null
            ? null
            : await requesterName(workspaceId, requestedBy),
      };
    },

    async projectLabourDays(workspaceId, projectIds, range) {
      if (projectIds?.length === 0)
        return { projects: [], employees: [], days: [] };
      const projects = await db.constructionProjectsProject.findMany({
        where: {
          workspaceId,
          deletedAt: null,
          ...(projectIds == null ? {} : { id: { in: projectIds } }),
        },
        select: { id: true, name: true },
      });
      const live = projects.map((project) => project.id);
      const days = await markedDays(
        workspaceId,
        live,
        range,
        projectIds == null,
      );
      const employees = await employeesOf(
        workspaceId,
        days.map((day) => day.employeeId),
      );
      return { projects, employees, days };
    },

    async labourDays(workspaceId, projectId, range) {
      const days = await labourDays(workspaceId, projectId, range);
      const employees = await employeesOf(
        workspaceId,
        days.map((day) => day.employeeId),
      );
      return { employees, days };
    },

    async labourLedger(workspaceId, projectId, range) {
      const [current, moved] = await Promise.all([
        currentEmployeeIds(workspaceId, projectId),
        db.constructionLabourLedgerEntry.findMany({
          where: {
            workspaceId,
            partyType: "employee",
            projectId,
            entryDate: between(range),
          },
          select: { partyId: true },
          distinct: ["partyId"],
        }),
      ]);
      const ids = [
        ...new Set([...current, ...moved.map((row) => row.partyId)]),
      ];
      const [employees, entries] = await Promise.all([
        employeesOf(workspaceId, ids),
        db.constructionLabourLedgerEntry.findMany({
          where: {
            workspaceId,
            partyType: "employee",
            partyId: { in: ids },
            entryDate: { lte: calendarDateToDb(range.to) },
          },
          select: { partyId: true, kind: true, amount: true, entryDate: true },
        }),
      ]);
      return { employees, entries: entries.map(toEntry) };
    },

    async musterRoll(workspaceId, projectId, range) {
      const [days, current, money] = await Promise.all([
        labourDays(workspaceId, projectId, range),
        currentEmployeeIds(workspaceId, projectId, range.to),
        db.constructionLabourLedgerEntry.findMany({
          where: {
            workspaceId,
            partyType: "employee",
            projectId,
            kind: { in: ["advance", "payment"] },
            entryDate: between(range),
          },
          select: { partyId: true, kind: true, amount: true, entryDate: true },
        }),
      ]);
      const employees = await employeesOf(workspaceId, [
        ...days.map((day) => day.employeeId),
        ...current,
        ...money.map((row) => row.partyId),
      ]);
      return { employees, days, entries: money.map(toEntry) };
    },

    async vendorLines(workspaceId, filter) {
      if (filter.projectIds?.length === 0)
        return { lines: [], vendorName: null, categoryName: null };
      const rows = await db.constructionLabourVendorAttendance.findMany({
        where: {
          workspaceId,
          ...(filter.projectIds == null
            ? {}
            : { projectId: { in: filter.projectIds } }),
          deletedAt: null,
          attendanceDate: between(filter.range),
          ...(filter.vendorId == null ? {} : { vendorId: filter.vendorId }),
        },
        include: {
          vendor: { select: { name: true } },
          lines:
            filter.labourCategoryId == null
              ? true
              : { where: { labourCategoryId: filter.labourCategoryId } },
        },
      });
      const [projects, categories, vendor] = await Promise.all([
        db.constructionProjectsProject.findMany({
          where: {
            workspaceId,
            id: { in: [...new Set(rows.map((row) => row.projectId))] },
          },
          select: { id: true, name: true },
        }),
        namesOf("category", workspaceId, [
          ...rows.flatMap((row) =>
            row.lines.map((line) => line.labourCategoryId),
          ),
          filter.labourCategoryId,
        ]),
        filter.vendorId == null
          ? null
          : db.constructionLabourVendor.findFirst({
              where: { workspaceId, id: filter.vendorId },
              select: { name: true },
            }),
      ]);
      const projectNames = new Map(projects.map((row) => [row.id, row.name]));
      return {
        lines: rows.flatMap((row) =>
          row.lines.map((line) => ({
            date: calendarDateFromDb(row.attendanceDate),
            projectName: projectNames.get(row.projectId) ?? "",
            vendorName: row.vendor.name,
            shiftName: line.shiftName,
            category: categories.get(line.labourCategoryId) ?? "",
            fullDayCount: line.fullDayCount,
            halfDayCount: line.halfDayCount,
            overtimeHundredths: hundredthsOf(line.overtimeHours.toString()),
            ratePerDay: line.ratePerDay,
            overtimePerHour: line.overtimePerHour,
            amount: line.amount,
          })),
        ),
        vendorName: vendor?.name ?? null,
        categoryName:
          filter.labourCategoryId == null
            ? null
            : (categories.get(filter.labourCategoryId) ?? null),
      };
    },
  };
}
