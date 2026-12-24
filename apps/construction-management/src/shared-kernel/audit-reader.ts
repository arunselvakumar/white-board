import { Prisma, type PrismaClient } from "@repo/construction-db";

import type { CalendarDate } from "./calendar-date";

/**
 * Reads `construction_organization.audit_events` for the Activity feeds
 * (ADR CM-0038 §1). The payload fields a feed relies on are read here and
 * only here, so a change to what a command records changes this file too.
 */

type Db = Pick<
  PrismaClient,
  "constructionOrganizationAuditEvent" | "$queryRaw"
>;

export type AuditRecord = {
  id: string;
  action: string;
  entityId: string;
  actorUserId: string;
  occurredAt: Date;
  before: unknown;
  after: unknown;
};

const SELECT = {
  id: true,
  action: true,
  entityId: true,
  actorUserId: true,
  occurredAt: true,
  before: true,
  after: true,
} as const;

/** Events of these entities with one of these actions, oldest first. */
export async function readAuditEvents(
  db: Db,
  input: {
    workspaceId: string;
    entityType: string;
    entityIds: readonly string[];
    /** Every action when left out. */
    actions?: readonly string[];
  },
): Promise<AuditRecord[]> {
  if (input.entityIds.length === 0) return [];
  return db.constructionOrganizationAuditEvent.findMany({
    where: {
      workspaceId: input.workspaceId,
      entityType: input.entityType,
      entityId: { in: [...new Set(input.entityIds)] },
      ...(input.actions == null ? {} : { action: { in: [...input.actions] } }),
    },
    select: SELECT,
    orderBy: [{ occurredAt: "asc" }, { id: "asc" }],
  });
}

/**
 * `employee.imported` events whose `after.employeeIds` lists the Employee:
 * one import writes one event for every row it added (`labour-import.ts`,
 * ADR CM-0055).
 */
export async function readEmployeeImports(
  db: Db,
  workspaceId: string,
  employeeId: string,
): Promise<AuditRecord[]> {
  return db.$queryRaw<AuditRecord[]>(Prisma.sql`
    SELECT id::text AS id, action, entity_id AS "entityId",
      actor_user_id AS "actorUserId", occurred_at AS "occurredAt",
      before, after
    FROM construction_organization.audit_events
    WHERE workspace_id = ${workspaceId}
      AND entity_type = 'employee'
      AND action = 'employee.imported'
      AND after -> 'employeeIds' @> to_jsonb(${employeeId}::text)
    ORDER BY occurred_at, id
  `);
}

export const ATTENDANCE_STATUSES = [
  "present",
  "half_day",
  "absent",
  "on_leave",
  "holiday",
] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

/** What an Employee attendance event keeps of the day (`labour-attendance-store.ts` `snapshot`). */
export type AttendanceAuditDay = {
  employeeId: string;
  projectId: string;
  date: string;
  status: AttendanceStatus;
  isPaidLeave: boolean;
};

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value != null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/** The day in a `labour_attendance.*` event's `before` or `after`, or null. */
export function attendanceAuditDay(value: unknown): AttendanceAuditDay | null {
  const day = record(value);
  if (day == null) return null;
  const { employeeId, projectId, date, status, isPaidLeave } = day;
  if (
    typeof employeeId !== "string" ||
    typeof projectId !== "string" ||
    typeof date !== "string" ||
    typeof status !== "string" ||
    !(ATTENDANCE_STATUSES as readonly string[]).includes(status)
  )
    return null;
  return {
    employeeId,
    projectId,
    date,
    status: status as AttendanceStatus,
    isPaidLeave: isPaidLeave === true,
  };
}

function projectIdsIn(value: unknown): string[] | null {
  const projectIds = record(value)?.["projectIds"];
  if (!Array.isArray(projectIds)) return null;
  return projectIds.filter((id): id is string => typeof id === "string");
}

/**
 * The Team Member's Projects after a `team_member.*` event
 * (`team-member-handlers.ts` `audit`), or null when the event does not
 * carry them (a password set, a photo change).
 */
export function teamMemberProjectIdsAfter(
  event: Pick<AuditRecord, "after">,
): string[] | null {
  return projectIdsIn(event.after);
}

/**
 * The `vendor.*` events that carry the Vendor's whole set of Projects in
 * `after.projectIds` (`prisma-vendor-store.ts`): Add Vendor, Edit Vendor,
 * and a Project's Teams save.
 */
export const VENDOR_PROJECT_ACTIONS = [
  "vendor.created",
  "vendor.updated",
  "vendor.projects_changed",
] as const;

/** The Vendor's Projects after one of `VENDOR_PROJECT_ACTIONS`, or null. */
export function vendorProjectIdsAfter(
  event: Pick<AuditRecord, "after">,
): string[] | null {
  return projectIdsIn(event.after);
}

/** One Project an audited command put an entity on, or took it off. */
export type AuditProjectChange = {
  projectId: string;
  change: "added" | "removed";
  event: AuditRecord;
};

/**
 * One entity's Project history (ADR CM-0038 §1): its events oldest first,
 * each event's set of Projects compared with the set before it (empty
 * before the first). An event whose set is null changes nothing; one that
 * `clears` takes the entity off every Project it was on.
 */
export function auditProjectChanges(
  events: readonly AuditRecord[],
  projectIdsAfter: (event: AuditRecord) => string[] | null,
  clears: (event: AuditRecord) => boolean = () => false,
): AuditProjectChange[] {
  const ordered = [...events].sort(
    (a, b) =>
      a.occurredAt.getTime() - b.occurredAt.getTime() ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
  const changes: AuditProjectChange[] = [];
  let current = new Set<string>();
  for (const event of ordered) {
    const next = clears(event)
      ? new Set<string>()
      : new Set(projectIdsAfter(event) ?? current);
    for (const projectId of next)
      if (!current.has(projectId))
        changes.push({ projectId, change: "added", event });
    for (const projectId of current)
      if (!next.has(projectId))
        changes.push({ projectId, change: "removed", event });
    current = next;
  }
  return changes;
}

/** One audited change as the Feed reads it (ADR CM-0080 §3). */
export type AuditChange = {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  actorUserId: string;
  occurredAt: Date;
  /** The document a file or a remark belongs to; null for other changes. */
  documentType: string | null;
  documentId: string | null;
  /** The record's number, name or title, when the event carries one. */
  label: string | null;
  projectId: string | null;
  /** Why, a remark's text or a file's name. */
  note: string | null;
  /** The day (`YYYY-MM-DD`) or month (`YYYY-MM`) it is about. */
  period: string | null;
};

export type AuditChangeWindow = {
  workspaceId: string;
  /** Dates `from` and `to`. */
  timeZone: string;
  /**
   * Where the feed's page before ended: only changes recorded on an earlier
   * day than `date`, or on it at `recordedAt` or earlier. Another kind of
   * entry may be dated apart from when it was recorded, so the two are not
   * one instant. Null from the newest.
   */
  before: { date: CalendarDate; recordedAt: Date } | null;
  /** How many different instants to read, newest first. */
  instants: number;
  from: string | null;
  to: string | null;
  /** Only these kinds of record; null for every kind. */
  entityTypes: readonly string[] | null;
  withoutActions: readonly string[];
  /** A further condition on `c`, an audit event; see `AUDIT_SUBJECT`. */
  where: Prisma.Sql;
};

/** What did it when nobody did: jobs and migrations. */
const SYSTEM_ACTOR = "system";

/** A payload field, from the state after the change or else before it. */
const payload = (field: string): Prisma.Sql =>
  Prisma.raw(`COALESCE(c.after ->> '${field}', c.before ->> '${field}')`);

const firstOf = (fields: readonly string[]): Prisma.Sql =>
  Prisma.sql`COALESCE(${Prisma.join(fields.map(payload))})`;

/**
 * The record an event `c` is about: a file's or a remark's document, else
 * the event's own entity.
 */
export const AUDIT_SUBJECT = {
  type: Prisma.sql`COALESCE(${payload("documentType")}, c.entity_type)`,
  id: Prisma.sql`CASE WHEN ${payload("documentType")} IS NULL THEN c.entity_id ELSE ${payload("documentId")} END`,
  projectId: payload("projectId"),
};

/**
 * A Company's audited changes made by people, newest first: every event of
 * the latest `instants` moments something was recorded. One command records
 * its events at one instant, so a batch is always read whole.
 */
export async function readAuditChanges(
  db: Db,
  window: AuditChangeWindow,
): Promise<AuditChange[]> {
  const { entityTypes, from, to, before, timeZone } = window;
  const startOf = (date: string, days = 0) =>
    Prisma.sql`(${date}::date + ${days}::int)::timestamp AT TIME ZONE ${timeZone}`;
  const matching = Prisma.sql`
    FROM construction_organization.audit_events c
    WHERE c.workspace_id = ${window.workspaceId}
      AND c.actor_user_id <> ${SYSTEM_ACTOR}
      AND c.action <> ALL(${[...window.withoutActions]}::text[])
      -- A Check In marks the day by itself; the entry is shown instead.
      AND NOT (c.entity_type = 'labour_attendance'
        AND COALESCE(c.after ->> 'fromCheckIn', '') = 'true')
      ${entityTypes == null ? Prisma.empty : Prisma.sql`AND ${AUDIT_SUBJECT.type} = ANY(${[...entityTypes]}::text[])`}
      ${
        before == null
          ? Prisma.empty
          : Prisma.sql`AND c.occurred_at < ${startOf(before.date, 1)}
            AND (c.occurred_at <= ${before.recordedAt}::timestamptz
              OR c.occurred_at < ${startOf(before.date)})`
      }
      ${from == null ? Prisma.empty : Prisma.sql`AND c.occurred_at >= ${startOf(from)}`}
      ${to == null ? Prisma.empty : Prisma.sql`AND c.occurred_at < ${startOf(to, 1)}`}
      ${window.where}`;
  const instants = await db.$queryRaw<{ at: Date }[]>(Prisma.sql`
    SELECT DISTINCT c.occurred_at AS at ${matching}
    ORDER BY c.occurred_at DESC
    LIMIT ${window.instants}
  `);
  const oldest = instants.at(-1)?.at;
  if (oldest == null) return [];
  return db.$queryRaw<AuditChange[]>(Prisma.sql`
    SELECT c.id::text AS id, c.action, c.entity_type AS "entityType",
      c.entity_id AS "entityId", c.actor_user_id AS "actorUserId",
      c.occurred_at AS "occurredAt",
      ${payload("documentType")} AS "documentType",
      CASE WHEN ${payload("documentType")} IS NULL THEN NULL ELSE ${payload("documentId")} END AS "documentId",
      ${firstOf(["number", "invoiceNumber", "label", "name", "title", "templateName"])} AS label,
      ${AUDIT_SUBJECT.projectId} AS "projectId",
      left(${firstOf(["closeReason", "cancelReason", "cancellationReason", "rejectionReason", "rejectReason", "lostReasonText", "reason", "body", "text", "fileName"])}, 200) AS note,
      ${firstOf(["month", "date"])} AS period
    ${matching}
      AND c.occurred_at >= ${oldest}::timestamptz
    ORDER BY c.occurred_at DESC, c.id DESC
  `);
}
