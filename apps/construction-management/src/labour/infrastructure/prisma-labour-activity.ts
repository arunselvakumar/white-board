import { Prisma, prisma, type PrismaClient } from "@repo/construction-db";

import { pageAfter, type ActivityKey } from "@/src/shared-kernel/activity-key";
import {
  attendanceAuditDay,
  auditProjectChanges,
  readAuditEvents,
  readEmployeeImports,
  VENDOR_PROJECT_ACTIONS,
  vendorProjectIdsAfter,
  type AttendanceAuditDay,
} from "@/src/shared-kernel/audit-reader";
import {
  calendarDateFromDb,
  todayIn,
  type CalendarDate,
} from "@/src/shared-kernel/calendar-date";

import {
  LABOUR_ACTIVITY_RANK,
  PROJECT_CHECK_IN_ACTIVITY_RANK,
  PROJECT_LABOUR_ACTIVITY_RANK,
  type ActivityCheckInPerson,
  type ActivityEmployee,
  type CheckedInPerson,
  type CheckInActivityRow,
  type CompanyActivityWindow,
  type CompanyCheckInWindow,
  type CompanyLabourMoveRow,
  type AttendanceLabel,
  type LabourActivitySource,
  type LabourActivityWindow,
  type LabourAttendanceChangeRow,
  type LabourAttendanceRow,
  type LabourMoveRow,
  type LabourProfileRow,
  type PersonCheckInWindow,
  type ProjectActivityWindow,
  type ProjectCheckInWindow,
  type ProjectLabourMoveKind,
  type ProjectLabourMoveRow,
  type VendorProjectChange,
} from "../application/labour-activity-ports";
import {
  ROLE_WORDS,
  type CheckInAction,
  type CheckInPersonKind,
} from "../domain/check-in";
import { PrismaDirectories } from "./prisma-directories";

type Sql = Prisma.Sql;

/** `AND (date, recorded, rank, id) < cursor`: rows after the cursor in feed order. */
function afterCursor(
  cursor: ActivityKey | null,
  columns: { date: string; recordedAt: string; rank: string; id: string },
): Sql {
  if (cursor == null) return Prisma.empty;
  return Prisma.sql`AND (${Prisma.raw(columns.date)}, ${Prisma.raw(columns.recordedAt)}, ${Prisma.raw(columns.rank)}, ${Prisma.raw(columns.id)})
    < (${cursor.date}::date, ${cursor.recordedAt}::timestamptz, ${cursor.rank}::int, ${cursor.id}::uuid)`;
}

function dateRange(
  column: string,
  from: CalendarDate | null,
  to: CalendarDate | null,
): Sql {
  return Prisma.sql`${from == null ? Prisma.empty : Prisma.sql`AND ${Prisma.raw(column)} >= ${from}::date`}
    ${to == null ? Prisma.empty : Prisma.sql`AND ${Prisma.raw(column)} <= ${to}::date`}`;
}

function label(
  day: Pick<AttendanceAuditDay, "status" | "isPaidLeave">,
): AttendanceLabel {
  return day.status === "on_leave" && day.isPaidLeave
    ? "paid_leave"
    : day.status;
}

/** "1.50" → "1.5"; null for none. */
function hours(value: string | null): string | null {
  if (value == null) return null;
  const number = Number(value);
  return number > 0 ? String(number) : null;
}

type MoveSqlRow = {
  id: string;
  eff: string;
  recorded_at: Date;
  rank: number;
  from_project_id: string | null;
  to_project_id: string | null;
  remark: string | null;
  created_by: string;
};

type AttendanceSqlRow = {
  id: string;
  eff: string;
  recorded_at: Date;
  rank: number;
  project_id: string | null;
  status: AttendanceAuditDay["status"];
  is_paid_leave: boolean;
  shift: string | null;
  check_in: string | null;
  check_out: string | null;
  overtime_hours: string | null;
  created_by: string;
};

type ProjectMoveSqlRow = {
  id: string;
  eff: string;
  recorded_at: Date;
  rank: number;
  kind: ProjectLabourMoveKind;
  other_project_id: string | null;
  employee_ids: string[];
  remark: string | null;
  created_by: string;
};

type CompanyMoveSqlRow = {
  id: string;
  eff: string;
  recorded_at: Date;
  rank: number;
  from_project_id: string | null;
  to_project_id: string | null;
  employee_ids: string[];
  remark: string | null;
  created_by: string;
};

type CheckInSqlRow = {
  id: string;
  eff: string;
  recorded_at: Date;
  rank: number;
  project_id: string | null;
  person_kind: CheckInPersonKind;
  person_id: string;
  action: CheckInAction;
  has_photo: boolean;
  latitude: number | null;
  longitude: number | null;
  accuracy_metres: number | null;
  outside_fence: boolean | null;
  metres_outside: number | null;
  voided: boolean;
  void_reason: string | null;
  created_by: string;
};

function checkInRow(row: CheckInSqlRow): CheckInActivityRow {
  return {
    key: {
      date: row.eff,
      recordedAt: row.recorded_at,
      rank: row.rank,
      id: row.id,
    },
    kind: "check_in",
    action: row.action,
    projectId: row.project_id,
    person: { kind: row.person_kind, id: row.person_id },
    hasPhoto: row.has_photo,
    location:
      row.latitude == null || row.longitude == null
        ? null
        : {
            latitude: row.latitude,
            longitude: row.longitude,
            accuracyMetres: row.accuracy_metres,
          },
    fence:
      row.outside_fence == null
        ? null
        : row.outside_fence
          ? "outside"
          : "inside",
    metresOutside: row.outside_fence == null ? null : (row.metres_outside ?? 0),
    voided: row.voided ? { reason: row.void_reason ?? "" } : null,
    by: row.created_by,
  };
}

/**
 * `check_in_events` in feed order (ADR CM-0044 §3): the attendance day,
 * the instant, the kind's rank, the row id; voided entries included.
 */
function checkInSql(
  rank: number,
  where: Sql,
  window: {
    before: ActivityKey | null;
    from: CalendarDate | null;
    to: CalendarDate | null;
    limit: number;
  },
): Sql {
  return Prisma.sql`
    SELECT e.id::text AS id, to_char(e.attendance_date, 'YYYY-MM-DD') AS eff,
      e.occurred_at AS recorded_at, ${rank}::int AS rank,
      e.project_id::text AS project_id, e.person_kind::text AS person_kind,
      e.person_id::text AS person_id, e.action::text AS action,
      e.photo_key IS NOT NULL AS has_photo,
      e.latitude::float8 AS latitude, e.longitude::float8 AS longitude,
      e.accuracy_metres::float8 AS accuracy_metres,
      e.outside_fence, e.metres_outside,
      e.voided_at IS NOT NULL AS voided, e.void_reason, e.created_by
    FROM construction_labour.check_in_events e
    WHERE ${where}
      ${dateRange("e.attendance_date", window.from, window.to)}
      ${afterCursor(window.before, { date: "e.attendance_date", recordedAt: "e.occurred_at", rank: String(rank), id: "e.id" })}
    ORDER BY e.attendance_date DESC, e.occurred_at DESC, e.id DESC
    LIMIT ${window.limit}
  `;
}

/** Which Projects' check-in entries a feed reads, and those under none. */
function checkInPlaces(window: {
  visibleProjectIds: readonly string[] | null;
  noProject: boolean;
  projectId: string | null;
}): Sql {
  const { visibleProjectIds: visible, noProject, projectId } = window;
  const places = [
    visible == null
      ? Prisma.sql`e.project_id IS NOT NULL`
      : Prisma.sql`e.project_id = ANY(${[...visible]}::uuid[])`,
    ...(noProject ? [Prisma.sql`e.project_id IS NULL`] : []),
  ];
  return Prisma.sql`
    ${projectId == null ? Prisma.empty : Prisma.sql`AND e.project_id = ${projectId}::uuid`}
    AND (${Prisma.join(places, " OR ")})`;
}

/**
 * The labour context's reads for the Activity feeds (ADR CM-0038 §1):
 * `employee_transfers`, `employee_attendance`, `check_in_events`, and the
 * Employee's, their attendance rows' and a Vendor's audit events through
 * the shared-kernel reader.
 */
export class PrismaLabourActivity implements LabourActivitySource {
  private readonly directories: PrismaDirectories;

  constructor(private readonly db: PrismaClient = prisma) {
    this.directories = new PrismaDirectories(db);
  }

  async find(workspaceId: string, employeeId: string) {
    return this.db.constructionLabourEmployee.findFirst({
      where: { id: employeeId, workspaceId, deletedAt: null },
      select: { id: true },
    });
  }

  async moves(window: LabourActivityWindow): Promise<LabourMoveRow[]> {
    const { visibleProjectIds: visible, projectId } = window;
    const rows = await this.db.$queryRaw<MoveSqlRow[]>(Prisma.sql`
      SELECT m.id::text AS id, to_char(m.eff_date, 'YYYY-MM-DD') AS eff,
        m.recorded_at, m.rank, m.from_project_id, m.to_project_id, m.remark,
        m.created_by
      FROM (
        SELECT t.id, t.from_project_id::text AS from_project_id,
          t.to_project_id::text AS to_project_id, t.remark, t.created_by,
          t.created_at AS recorded_at,
          CASE WHEN t.to_project_id IS NULL THEN t.transfer_date - 1 ELSE t.transfer_date END AS eff_date,
          CASE
            WHEN t.from_project_id IS NULL THEN ${LABOUR_ACTIVITY_RANK.project_added}::int
            WHEN t.to_project_id IS NULL THEN ${LABOUR_ACTIVITY_RANK.project_removed}::int
            ELSE ${LABOUR_ACTIVITY_RANK.transferred}::int
          END AS rank
        FROM construction_labour.employee_transfers t
        WHERE t.workspace_id = ${window.workspaceId}
          AND t.employee_id = ${window.employeeId}::uuid
          ${
            projectId == null
              ? Prisma.empty
              : Prisma.sql`AND (t.from_project_id = ${projectId}::uuid OR t.to_project_id = ${projectId}::uuid)`
          }
          ${
            visible == null
              ? Prisma.empty
              : Prisma.sql`AND (t.from_project_id = ANY(${visible}::uuid[]) OR t.to_project_id = ANY(${visible}::uuid[]))`
          }
      ) m
      WHERE TRUE
        ${dateRange("m.eff_date", window.from, window.to)}
        ${afterCursor(window.before, { date: "m.eff_date", recordedAt: "m.recorded_at", rank: "m.rank", id: "m.id" })}
      ORDER BY m.eff_date DESC, m.recorded_at DESC, m.rank DESC, m.id DESC
      LIMIT ${window.limit}
    `);
    return rows.map((row) => ({
      key: {
        date: row.eff,
        recordedAt: row.recorded_at,
        rank: row.rank,
        id: row.id,
      },
      kind:
        row.from_project_id == null
          ? "project_added"
          : row.to_project_id == null
            ? "project_removed"
            : "transferred",
      fromProjectId: row.from_project_id,
      toProjectId: row.to_project_id,
      remark: row.remark,
      by: row.created_by,
    }));
  }

  private projectScope(window: LabourActivityWindow): Sql {
    const { visibleProjectIds: visible, projectId } = window;
    return Prisma.sql`${
      projectId == null
        ? Prisma.empty
        : Prisma.sql`AND a.project_id = ${projectId}::uuid`
    } ${
      visible == null
        ? Prisma.empty
        : Prisma.sql`AND (a.project_id IS NULL OR a.project_id = ANY(${visible}::uuid[]))`
    }`;
  }

  async attendance(
    window: LabourActivityWindow,
  ): Promise<LabourAttendanceRow[]> {
    const rank = LABOUR_ACTIVITY_RANK.attendance;
    const rows = await this.db.$queryRaw<AttendanceSqlRow[]>(Prisma.sql`
      SELECT a.id::text AS id, to_char(a.attendance_date, 'YYYY-MM-DD') AS eff,
        a.created_at AS recorded_at, ${rank}::int AS rank,
        a.project_id::text AS project_id, a.status::text AS status,
        a.is_paid_leave, a.shift, a.check_in, a.check_out, a.created_by,
        (SELECT SUM(o.hours)::text FROM construction_labour.employee_overtime o
          WHERE o.attendance_id = a.id) AS overtime_hours
      FROM construction_labour.employee_attendance a
      WHERE a.workspace_id = ${window.workspaceId}
        AND a.employee_id = ${window.employeeId}::uuid
        AND a.deleted_at IS NULL
        ${this.projectScope(window)}
        ${dateRange("a.attendance_date", window.from, window.to)}
        ${afterCursor(window.before, { date: "a.attendance_date", recordedAt: "a.created_at", rank: String(rank), id: "a.id" })}
      ORDER BY a.attendance_date DESC, a.created_at DESC, a.id DESC
      LIMIT ${window.limit}
    `);
    return rows.map((row) => ({
      key: {
        date: row.eff,
        recordedAt: row.recorded_at,
        rank: row.rank,
        id: row.id,
      },
      kind: "attendance",
      projectId: row.project_id,
      status: label({ status: row.status, isPaidLeave: row.is_paid_leave }),
      shift: row.shift,
      checkIn: row.check_in?.trim() ?? null,
      checkOut: row.check_out?.trim() ?? null,
      overtimeHours: hours(row.overtime_hours),
      by: row.created_by,
    }));
  }

  async attendanceChanges(
    window: LabourActivityWindow & { since: CalendarDate | null },
  ): Promise<LabourAttendanceChangeRow[]> {
    const from =
      window.since == null
        ? window.from
        : window.from == null || window.since > window.from
          ? window.since
          : window.from;
    const to =
      window.before == null
        ? window.to
        : window.to == null || window.before.date < window.to
          ? window.before.date
          : window.to;
    // Cleared rows count: a cleared day keeps its tombstone and its events.
    const days = await this.db.$queryRaw<
      { id: string; eff: string; project_id: string | null }[]
    >(Prisma.sql`
      SELECT a.id::text AS id, to_char(a.attendance_date, 'YYYY-MM-DD') AS eff,
        a.project_id::text AS project_id
      FROM construction_labour.employee_attendance a
      WHERE a.workspace_id = ${window.workspaceId}
        AND a.employee_id = ${window.employeeId}::uuid
        ${this.projectScope(window)}
        ${dateRange("a.attendance_date", from, to)}
    `);
    if (days.length === 0) return [];
    const byId = new Map(days.map((day) => [day.id, day]));
    const events = await readAuditEvents(this.db, {
      workspaceId: window.workspaceId,
      entityType: "labour_attendance",
      entityIds: [...byId.keys()],
      actions: [
        "labour_attendance.updated",
        "labour_attendance.paid_leave_changed",
        "labour_attendance.cleared",
      ],
    });
    const rows: LabourAttendanceChangeRow[] = [];
    for (const event of events) {
      const day = byId.get(event.entityId);
      const before = attendanceAuditDay(event.before);
      if (day == null || before == null) continue;
      if (event.action === "labour_attendance.cleared") {
        rows.push({
          key: {
            date: day.eff,
            recordedAt: event.occurredAt,
            rank: LABOUR_ACTIVITY_RANK.attendance_cleared,
            id: event.id,
          },
          kind: "attendance_cleared",
          projectId: day.project_id,
          from: label(before),
          to: null,
          by: event.actorUserId,
        });
        continue;
      }
      const after = attendanceAuditDay(event.after);
      if (after == null || label(after) === label(before)) continue;
      rows.push({
        key: {
          date: day.eff,
          recordedAt: event.occurredAt,
          rank: LABOUR_ACTIVITY_RANK.attendance_changed,
          id: event.id,
        },
        kind: "attendance_changed",
        projectId: day.project_id,
        from: label(before),
        to: label(after),
        by: event.actorUserId,
      });
    }
    return pageAfter(rows, window.before, window.limit);
  }

  async profile(
    window: LabourActivityWindow & { timeZone: string },
  ): Promise<LabourProfileRow[]> {
    // Profile entries name no Project.
    if (window.projectId != null) return [];
    const employee = await this.db.constructionLabourEmployee.findFirst({
      where: { id: window.employeeId, workspaceId: window.workspaceId },
      select: { id: true, joiningDate: true, createdAt: true, createdBy: true },
    });
    if (employee == null) return [];
    const [imports, events] = await Promise.all([
      readEmployeeImports(this.db, window.workspaceId, employee.id),
      readAuditEvents(this.db, {
        workspaceId: window.workspaceId,
        entityType: "employee",
        entityIds: [employee.id],
        actions: ["employee.activated", "employee.deactivated"],
      }),
    ]);
    const rows: LabourProfileRow[] = [
      {
        key: {
          date: calendarDateFromDb(employee.joiningDate),
          recordedAt: employee.createdAt,
          rank: LABOUR_ACTIVITY_RANK.added,
          id: employee.id,
        },
        kind: "added",
        imported: imports.length > 0,
        by: employee.createdBy,
      },
      ...events.map((event): LabourProfileRow => ({
        key: {
          date: todayIn(window.timeZone, event.occurredAt),
          recordedAt: event.occurredAt,
          rank: LABOUR_ACTIVITY_RANK.activated,
          id: event.id,
        },
        kind:
          event.action === "employee.activated" ? "activated" : "deactivated",
        imported: false,
        by: event.actorUserId,
      })),
    ];
    return pageAfter(
      rows.filter(
        (row) =>
          (window.from == null || row.key.date >= window.from) &&
          (window.to == null || row.key.date <= window.to),
      ),
      window.before,
      window.limit,
    );
  }

  async checkIns(window: PersonCheckInWindow): Promise<CheckInActivityRow[]> {
    const { person } = window;
    if (window.visibleProjectIds?.length === 0 && !window.noProject) return [];
    const rows = await this.db.$queryRaw<CheckInSqlRow[]>(
      checkInSql(
        LABOUR_ACTIVITY_RANK.check_in,
        Prisma.sql`e.workspace_id = ${window.workspaceId}
          AND e.person_kind = ${person.kind}::construction_labour.check_in_person_kind
          AND e.person_id = ${person.id}::uuid
          ${checkInPlaces(window)}`,
        window,
      ),
    );
    return rows.map(checkInRow);
  }

  async vendor(workspaceId: string, vendorId: string) {
    return this.db.constructionLabourVendor.findFirst({
      where: { id: vendorId, workspaceId, deletedAt: null },
      select: { id: true },
    });
  }

  async vendorProjectChanges(
    workspaceId: string,
    vendorId: string,
  ): Promise<VendorProjectChange[]> {
    const events = await readAuditEvents(this.db, {
      workspaceId,
      entityType: "vendor",
      entityIds: [vendorId],
      actions: VENDOR_PROJECT_ACTIONS,
    });
    return auditProjectChanges(events, vendorProjectIdsAfter).map(
      ({ projectId, change, event }) => ({
        projectId,
        change,
        eventId: event.id,
        occurredAt: event.occurredAt,
        by: event.actorUserId,
      }),
    );
  }

  async projectCheckIns(
    window: ProjectCheckInWindow,
  ): Promise<CheckInActivityRow[]> {
    if (window.kinds.length === 0) return [];
    const kinds = [...window.kinds];
    const rows = await this.db.$queryRaw<CheckInSqlRow[]>(
      checkInSql(
        PROJECT_CHECK_IN_ACTIVITY_RANK,
        Prisma.sql`e.workspace_id = ${window.workspaceId}
          AND e.project_id = ${window.projectId}::uuid
          AND e.person_kind::text = ANY(${kinds}::text[])`,
        window,
      ),
    );
    return rows.map(checkInRow);
  }

  async checkInPeople(
    workspaceId: string,
    people: readonly { kind: CheckInPersonKind; id: string }[],
  ): Promise<Map<string, ActivityCheckInPerson>> {
    const ids = (kind: CheckInPersonKind) => [
      ...new Set(
        people
          .filter((person) => person.kind === kind)
          .map((person) => person.id),
      ),
    ];
    const vendorIds = ids("vendor");
    const [employees, vendors] = await Promise.all([
      this.employees(workspaceId, ids("employee")),
      vendorIds.length === 0
        ? []
        : this.db.constructionLabourVendor.findMany({
            where: { workspaceId, id: { in: vendorIds } },
            select: { id: true, name: true, deletedAt: true },
          }),
    ]);
    const found = new Map<string, ActivityCheckInPerson>();
    for (const employee of employees.values())
      found.set(`employee:${employee.id}`, {
        name: employee.name,
        role: employee.role,
        deleted: employee.deleted,
        userId: employee.userId,
      });
    for (const vendor of vendors)
      found.set(`vendor:${vendor.id}`, {
        name: vendor.name,
        role: ROLE_WORDS.vendor,
        deleted: vendor.deletedAt != null,
        userId: null,
      });
    return found;
  }

  async projectMoves(
    window: ProjectActivityWindow,
  ): Promise<ProjectLabourMoveRow[]> {
    const project = window.projectId;
    const rank = PROJECT_LABOUR_ACTIVITY_RANK;
    const rows = await this.db.$queryRaw<ProjectMoveSqlRow[]>(Prisma.sql`
      WITH moves AS (
        SELECT t.id, t.employee_id, t.transfer_date, t.remark, t.created_at,
          t.created_by,
          CASE
            WHEN t.to_project_id = ${project}::uuid AND t.from_project_id IS NULL THEN 'employee_added'
            WHEN t.to_project_id = ${project}::uuid THEN 'transferred_in'
            WHEN t.to_project_id IS NULL THEN 'employee_removed'
            ELSE 'transferred_out'
          END AS kind,
          CASE WHEN t.to_project_id = ${project}::uuid THEN t.from_project_id ELSE t.to_project_id END
            AS other_project_id
        FROM construction_labour.employee_transfers t
        WHERE t.workspace_id = ${window.workspaceId}
          AND (t.to_project_id = ${project}::uuid OR t.from_project_id = ${project}::uuid)
      ), batches AS (
        SELECT kind, other_project_id, remark, created_by,
          created_at AS recorded_at,
          CASE WHEN kind = 'employee_removed' THEN transfer_date - 1 ELSE transfer_date END AS eff_date,
          CASE kind
            WHEN 'employee_added' THEN ${rank.employee_added}::int
            WHEN 'transferred_in' THEN ${rank.transferred_in}::int
            WHEN 'transferred_out' THEN ${rank.transferred_out}::int
            ELSE ${rank.employee_removed}::int
          END AS rank,
          (array_agg(id ORDER BY id))[1] AS id,
          array_agg(employee_id::text ORDER BY employee_id) AS employee_ids
        FROM moves
        GROUP BY kind, other_project_id, transfer_date, remark, created_at, created_by
      )
      SELECT b.id::text AS id, to_char(b.eff_date, 'YYYY-MM-DD') AS eff,
        b.recorded_at, b.rank, b.kind, b.other_project_id::text AS other_project_id,
        b.employee_ids, b.remark, b.created_by
      FROM batches b
      WHERE TRUE
        ${dateRange("b.eff_date", window.from, window.to)}
        ${afterCursor(window.before, { date: "b.eff_date", recordedAt: "b.recorded_at", rank: "b.rank", id: "b.id" })}
      ORDER BY b.eff_date DESC, b.recorded_at DESC, b.rank DESC, b.id DESC
      LIMIT ${window.limit}
    `);
    return rows.map((row) => ({
      key: {
        date: row.eff,
        recordedAt: row.recorded_at,
        rank: row.rank,
        id: row.id,
      },
      kind: row.kind,
      otherProjectId: row.other_project_id,
      employeeIds: row.employee_ids,
      remark: row.remark,
      by: row.created_by,
    }));
  }

  async companyMoves(
    window: CompanyActivityWindow,
  ): Promise<CompanyLabourMoveRow[]> {
    const { visibleProjectIds: visible, projectId } = window;
    if (visible?.length === 0) return [];
    const rank = PROJECT_LABOUR_ACTIVITY_RANK;
    const rows = await this.db.$queryRaw<CompanyMoveSqlRow[]>(Prisma.sql`
      WITH batches AS (
        SELECT t.from_project_id, t.to_project_id, t.remark, t.created_by,
          t.created_at AS recorded_at,
          CASE WHEN t.to_project_id IS NULL THEN t.transfer_date - 1 ELSE t.transfer_date END AS eff_date,
          CASE
            WHEN t.from_project_id IS NULL THEN ${rank.employee_added}::int
            WHEN t.to_project_id IS NULL THEN ${rank.employee_removed}::int
            ELSE ${rank.transferred_in}::int
          END AS rank,
          (array_agg(t.id ORDER BY t.id))[1] AS id,
          array_agg(t.employee_id::text ORDER BY t.employee_id) AS employee_ids
        FROM construction_labour.employee_transfers t
        WHERE t.workspace_id = ${window.workspaceId}
          ${
            projectId == null
              ? Prisma.empty
              : Prisma.sql`AND (t.from_project_id = ${projectId}::uuid OR t.to_project_id = ${projectId}::uuid)`
          }
          ${
            visible == null
              ? Prisma.empty
              : Prisma.sql`AND (t.from_project_id = ANY(${[...visible]}::uuid[]) OR t.to_project_id = ANY(${[...visible]}::uuid[]))`
          }
        GROUP BY t.from_project_id, t.to_project_id, t.transfer_date, t.remark,
          t.created_at, t.created_by
      )
      SELECT b.id::text AS id, to_char(b.eff_date, 'YYYY-MM-DD') AS eff,
        b.recorded_at, b.rank, b.from_project_id::text AS from_project_id,
        b.to_project_id::text AS to_project_id, b.employee_ids, b.remark,
        b.created_by
      FROM batches b
      WHERE TRUE
        ${dateRange("b.eff_date", window.from, window.to)}
        ${afterCursor(window.before, { date: "b.eff_date", recordedAt: "b.recorded_at", rank: "b.rank", id: "b.id" })}
      ORDER BY b.eff_date DESC, b.recorded_at DESC, b.rank DESC, b.id DESC
      LIMIT ${window.limit}
    `);
    return rows.map((row) => ({
      key: {
        date: row.eff,
        recordedAt: row.recorded_at,
        rank: row.rank,
        id: row.id,
      },
      kind:
        row.from_project_id == null
          ? "employee_added"
          : row.to_project_id == null
            ? "employee_removed"
            : "employee_transferred",
      fromProjectId: row.from_project_id,
      toProjectId: row.to_project_id,
      employeeIds: row.employee_ids,
      remark: row.remark,
      by: row.created_by,
    }));
  }

  async companyCheckIns(
    window: CompanyCheckInWindow,
  ): Promise<CheckInActivityRow[]> {
    if (window.visibleProjectIds?.length === 0 && !window.noProject) return [];
    const rows = await this.db.$queryRaw<CheckInSqlRow[]>(
      checkInSql(
        PROJECT_CHECK_IN_ACTIVITY_RANK,
        Prisma.sql`e.workspace_id = ${window.workspaceId}
          ${checkInPlaces(window)}`,
        window,
      ),
    );
    return rows.map(checkInRow);
  }

  async checkedInOn(
    places: Parameters<LabourActivitySource["checkedInOn"]>[0],
    date: CalendarDate,
  ): Promise<CheckedInPerson[]> {
    if (places.visibleProjectIds?.length === 0 && !places.noProject) return [];
    const rows = await this.db.$queryRaw<
      { kind: CheckInPersonKind; id: string; at: Date }[]
    >(Prisma.sql`
      SELECT e.person_kind::text AS kind, e.person_id::text AS id,
        min(e.occurred_at) AS at
      FROM construction_labour.check_in_events e
      WHERE e.workspace_id = ${places.workspaceId}
        AND e.attendance_date = ${date}::date
        AND e.action::text = 'check_in' AND e.voided_at IS NULL
        ${checkInPlaces(places)}
      GROUP BY e.person_kind, e.person_id
      ORDER BY at DESC, id
    `);
    return rows.map(({ kind, id, at }) => ({ person: { kind, id }, at }));
  }

  async employees(
    workspaceId: string,
    ids: readonly string[],
  ): Promise<Map<string, ActivityEmployee>> {
    if (ids.length === 0) return new Map();
    const rows = await this.db.constructionLabourEmployee.findMany({
      where: { workspaceId, id: { in: [...new Set(ids)] } },
      select: {
        id: true,
        name: true,
        employeeCode: true,
        roleId: true,
        deletedAt: true,
        teamMemberId: true,
      },
    });
    const [roles, members] = await Promise.all([
      this.directories.roles.find(
        workspaceId,
        rows.map((row) => row.roleId),
      ),
      this.db.constructionOrganizationTeamMember.findMany({
        where: {
          workspaceId,
          id: {
            in: rows.flatMap((row) =>
              row.teamMemberId == null ? [] : [row.teamMemberId],
            ),
          },
        },
        select: { id: true, userId: true },
      }),
    ]);
    const userIds = new Map(members.map((one) => [one.id, one.userId]));
    return new Map(
      rows.map((row) => [
        row.id,
        {
          id: row.id,
          name: row.name,
          employeeCode: row.employeeCode,
          role: roles.get(row.roleId)?.name ?? null,
          deleted: row.deletedAt != null,
          userId:
            row.teamMemberId == null
              ? null
              : (userIds.get(row.teamMemberId) ?? null),
        },
      ]),
    );
  }
}
