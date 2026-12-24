import type { Prisma, PrismaClient } from "@repo/construction-db";

import { recordAudit } from "@/src/shared-kernel/audit";
import {
  calendarDateToDb,
  type CalendarDate,
} from "@/src/shared-kernel/calendar-date";
import { newId } from "@/src/shared-kernel/ids";

// The Employees behind sign-in memberships (ADR CM-0062), for what the
// organization context does to a membership in its own transaction:
// creating a Company, transferring ownership, My Profile. The composition
// root hands these to the organization context; it never imports labour.

type Tx = Prisma.TransactionClient;

/** The live Employee of a sign-in membership. */
export type MemberEmployee = {
  id: string;
  roleId: string;
  isActive: boolean;
  projectIds: string[];
};

/** The live Employees of these memberships, by membership id. */
export async function employeesOfMembers(
  db: Pick<PrismaClient, "constructionLabourEmployee">,
  workspaceId: string,
  memberIds: readonly string[],
): Promise<Map<string, MemberEmployee>> {
  if (memberIds.length === 0) return new Map();
  const rows = await db.constructionLabourEmployee.findMany({
    where: {
      workspaceId,
      deletedAt: null,
      teamMemberId: { in: [...new Set(memberIds)] },
    },
    select: {
      id: true,
      roleId: true,
      isActive: true,
      teamMemberId: true,
      projects: { select: { projectId: true } },
    },
  });
  return new Map(
    rows.flatMap((row) =>
      row.teamMemberId == null
        ? []
        : [
            [
              row.teamMemberId,
              {
                id: row.id,
                roleId: row.roleId,
                isActive: row.isActive,
                projectIds: row.projects.map((project) => project.projectId),
              },
            ],
          ],
    ),
  );
}

/**
 * The Owner's Employee of a new Company (ADR CM-0062 §4), inside the
 * Company's own transaction: their name, mobile and email, on the Owner
 * Role, joining the day the Company was made, on a monthly wage of ₹0 with
 * no overtime, 8 hours a day and Sunday off. An admin fills in the rest.
 */
export async function insertOwnerEmployee(
  tx: Tx,
  input: {
    workspaceId: string;
    memberId: string;
    roleId: string;
    name: string;
    mobile: string | null;
    email: string | null;
    joiningDate: CalendarDate;
    by: string;
    now: Date;
  },
): Promise<void> {
  const id = newId(input.now.getTime());
  await tx.constructionLabourEmployee.create({
    data: {
      id,
      workspaceId: input.workspaceId,
      name: input.name,
      roleId: input.roleId,
      teamMemberId: input.memberId,
      joiningDate: calendarDateToDb(input.joiningDate),
      mobile: input.mobile,
      email: input.email,
      wageType: "monthly",
      wagePerMonth: 0,
      overtimeWagePerHour: 0,
      workingHoursPerDay: 8,
      weeklyHolidays: [0],
      isActive: true,
      createdAt: input.now,
      updatedAt: input.now,
      createdBy: input.by,
      updatedBy: input.by,
    },
  });
  await recordAudit(tx, {
    workspaceId: input.workspaceId,
    actorUserId: input.by,
    action: "employee.created",
    entityType: "employee",
    entityId: id,
    after: {
      name: input.name,
      roleId: input.roleId,
      teamMemberId: input.memberId,
      joiningDate: input.joiningDate,
      wageType: "monthly",
      wagePerMonth: 0,
      isOwner: true,
    },
    occurredAt: input.now,
  });
}

/**
 * Puts the Employees of these memberships on these Roles alone, each audited
 * `employee.updated` (transfer ownership, ADR CM-0062 §4). A membership
 * without a live Employee is skipped.
 */
export async function setMemberEmployeeRoles(
  tx: Tx,
  input: {
    workspaceId: string;
    changes: readonly { memberId: string; roleId: string }[];
    by: string;
    now: Date;
  },
): Promise<void> {
  for (const change of input.changes) {
    const row = await tx.constructionLabourEmployee.findFirst({
      where: {
        workspaceId: input.workspaceId,
        teamMemberId: change.memberId,
        deletedAt: null,
      },
      select: { id: true, roleId: true, additionalRoleIds: true },
    });
    if (row == null) continue;
    if (row.roleId === change.roleId && row.additionalRoleIds.length === 0)
      continue;
    await tx.constructionLabourEmployee.update({
      where: { id: row.id },
      data: {
        roleId: change.roleId,
        additionalRoleIds: [],
        updatedAt: input.now,
        updatedBy: input.by,
      },
    });
    await recordAudit(tx, {
      workspaceId: input.workspaceId,
      actorUserId: input.by,
      action: "employee.updated",
      entityType: "employee",
      entityId: row.id,
      before: {
        roleId: row.roleId,
        additionalRoleIds: row.additionalRoleIds,
      },
      after: { roleId: change.roleId, additionalRoleIds: [] },
      occurredAt: input.now,
    });
  }
}

/** What My Profile changes about a person that their Employee holds too. */
export type ProfileDetails = {
  name: string;
  mobile: string | null;
  email: string | null;
  address: string | null;
  emergencyContact: string | null;
};

/**
 * Writes My Profile's details to the membership's Employee (ADR CM-0062
 * §2), audited `employee.updated` with what changed. Returns the
 * Employee's id, or null when the membership has none.
 */
export async function followProfile(
  db: PrismaClient,
  input: {
    workspaceId: string;
    memberId: string;
    details: ProfileDetails;
    by: string;
    now: Date;
  },
): Promise<string | null> {
  return db.$transaction(async (tx) => {
    const row = await tx.constructionLabourEmployee.findFirst({
      where: {
        workspaceId: input.workspaceId,
        teamMemberId: input.memberId,
        deletedAt: null,
      },
      select: {
        id: true,
        name: true,
        mobile: true,
        email: true,
        address: true,
        emergencyContact: true,
      },
    });
    if (row == null) return null;
    const keys = [
      "name",
      "mobile",
      "email",
      "address",
      "emergencyContact",
    ] as const;
    const changed = keys.filter((key) => row[key] !== input.details[key]);
    if (changed.length === 0) return row.id;
    await tx.constructionLabourEmployee.update({
      where: { id: row.id },
      data: { ...input.details, updatedAt: input.now, updatedBy: input.by },
    });
    await recordAudit(tx, {
      workspaceId: input.workspaceId,
      actorUserId: input.by,
      action: "employee.updated",
      entityType: "employee",
      entityId: row.id,
      before: Object.fromEntries(changed.map((key) => [key, row[key]])),
      after: {
        ...Object.fromEntries(changed.map((key) => [key, input.details[key]])),
        // The feeds show the profile's own change instead (`audit-reader.ts`).
        fromMyProfile: true,
      },
      occurredAt: input.now,
    });
    return row.id;
  });
}
