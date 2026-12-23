import { Prisma, type PrismaClient } from "@repo/construction-db";

import {
  calendarDateToDb,
  type CalendarDate,
} from "@/src/shared-kernel/calendar-date";

type Db = Pick<
  PrismaClient | Prisma.TransactionClient,
  "constructionLabourEmployeeTransfer"
>;

/**
 * Which of these Employees worked on `projectId` on `date` (CM-206, ADR
 * CM-0033, CM-0055): the latest history row on or before it that names the
 * Project moves them onto it. An Employee may be on other Projects too;
 * attendance (CM-210) marks a day on each Project they were on.
 */
export async function onProjectOn(
  db: Db,
  employeeIds: readonly string[],
  projectId: string,
  date: CalendarDate,
): Promise<Set<string>> {
  if (employeeIds.length === 0) return new Set();
  const rows = await db.constructionLabourEmployeeTransfer.findMany({
    where: {
      employeeId: { in: [...new Set(employeeIds)] },
      transferDate: { lte: calendarDateToDb(date) },
      OR: [{ toProjectId: projectId }, { fromProjectId: projectId }],
    },
    orderBy: [{ transferDate: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    select: { employeeId: true, toProjectId: true },
  });
  // Oldest first, so the last row seen per Employee wins.
  const on = new Map<string, boolean>();
  for (const row of rows) on.set(row.employeeId, row.toProjectId === projectId);
  return new Set([...on].filter(([, isOn]) => isOn).map(([id]) => id));
}

/**
 * The Projects one Employee was on at `date`, by the rule of `onProjectOn`:
 * the latest history row on or before it that names a Project decides.
 * Deleted Projects are not left out.
 */
export async function projectIdsOn(
  db: Db,
  workspaceId: string,
  employeeId: string,
  date: CalendarDate,
): Promise<string[]> {
  const rows = await db.constructionLabourEmployeeTransfer.findMany({
    where: {
      workspaceId,
      employeeId,
      transferDate: { lte: calendarDateToDb(date) },
    },
    orderBy: [{ transferDate: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    select: { fromProjectId: true, toProjectId: true },
  });
  const on = new Set<string>();
  for (const { fromProjectId, toProjectId } of rows) {
    if (fromProjectId != null) on.delete(fromProjectId);
    if (toProjectId != null) on.add(toProjectId);
  }
  return [...on];
}

/**
 * Whether the Employee was under no Project on `date` (ADR CM-0058), by the
 * company-wide sheet's rule (ADR CM-0057): joined by then, and on no live
 * Project. A deleted Project counts as none.
 */
export async function onNoProjectOn(
  db: Pick<
    PrismaClient | Prisma.TransactionClient,
    | "constructionLabourEmployee"
    | "constructionLabourEmployeeTransfer"
    | "constructionProjectsProject"
  >,
  workspaceId: string,
  employeeId: string,
  date: CalendarDate,
): Promise<boolean> {
  const day = calendarDateToDb(date);
  const joined = await db.constructionLabourEmployee.findFirst({
    where: {
      id: employeeId,
      workspaceId,
      deletedAt: null,
      joiningDate: { lte: day },
    },
    select: { id: true },
  });
  if (joined == null) return false;
  const on = await projectIdsOn(db, workspaceId, employeeId, date);
  if (on.length === 0) return true;
  const live = await db.constructionProjectsProject.findFirst({
    where: { workspaceId, id: { in: on }, deletedAt: null },
    select: { id: true },
  });
  return live == null;
}

/**
 * The active Employees on a Project on `date`, whatever their Role (ADR
 * CM-0055 §3): joined by then, and the latest history row on or before it
 * that names the Project moves them onto it. Their other Projects do not
 * matter. Ids only; the caller reads the rows it needs.
 */
export async function activeEmployeeIdsOn(
  db: Pick<PrismaClient | Prisma.TransactionClient, "$queryRaw">,
  workspaceId: string,
  projectId: string,
  date: CalendarDate,
): Promise<string[]> {
  const day = calendarDateToDb(date);
  const rows = await db.$queryRaw<{ id: string }[]>(Prisma.sql`
    SELECT e.id::text AS id
    FROM construction_labour.employees e
    WHERE e.workspace_id = ${workspaceId}
      AND e.deleted_at IS NULL
      AND e.is_active
      AND e.joining_date <= ${day}
      AND (
        SELECT t.to_project_id IS NOT DISTINCT FROM ${projectId}::uuid
        FROM construction_labour.employee_transfers t
        WHERE t.employee_id = e.id
          AND t.transfer_date <= ${day}
          AND (t.to_project_id = ${projectId}::uuid
            OR t.from_project_id = ${projectId}::uuid)
        ORDER BY t.transfer_date DESC, t.created_at DESC, t.id DESC
        LIMIT 1
      )
  `);
  return rows.map((row) => row.id);
}

/**
 * Every Project each Employee of the Company was on at `date`, by the same
 * rule as `onProjectOn`: per Employee and Project, the latest history row on
 * or before the date that names the Project decides. Employees on none are
 * left out.
 */
export async function projectsByEmployeeOn(
  db: Pick<PrismaClient | Prisma.TransactionClient, "$queryRaw">,
  workspaceId: string,
  date: CalendarDate,
): Promise<Map<string, string[]>> {
  const day = calendarDateToDb(date);
  const rows = await db.$queryRaw<
    { employee_id: string; project_id: string }[]
  >(Prisma.sql`
    SELECT last.employee_id::text AS employee_id,
      last.project_id::text AS project_id
    FROM (
      SELECT DISTINCT ON (t.employee_id, p.project_id)
        t.employee_id, p.project_id,
        t.to_project_id IS NOT DISTINCT FROM p.project_id AS is_on
      FROM construction_labour.employee_transfers t
      CROSS JOIN LATERAL (VALUES (t.to_project_id), (t.from_project_id))
        AS p(project_id)
      WHERE t.workspace_id = ${workspaceId}
        AND t.transfer_date <= ${day}
        AND p.project_id IS NOT NULL
      ORDER BY t.employee_id, p.project_id, t.transfer_date DESC,
        t.created_at DESC, t.id DESC
    ) last
    WHERE last.is_on
    ORDER BY last.employee_id, last.project_id
  `);
  const projects = new Map<string, string[]>();
  for (const row of rows) {
    const list = projects.get(row.employee_id);
    if (list == null) projects.set(row.employee_id, [row.project_id]);
    else list.push(row.project_id);
  }
  return projects;
}
