import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { prisma, type Prisma } from "@repo/construction-db";
import { describe, expect, it } from "vitest";

import { PermissionSet, can } from "@/src/shared-kernel/access";
import { loadMemberAccess } from "@/src/shared-kernel/access/prisma-access-reader";
import { newCompany } from "@/test/companies";
import { seedEmployee, seededRoleId } from "@/test/employees";

const MIGRATIONS = join(
  __dirname,
  "../../../../../packages/db/construction/prisma/migrations",
);

const TABLES = [
  {
    schema: "construction_organization",
    table: "team_members",
    migration: "20261222130000_construction_organization_additional_roles",
  },
  {
    schema: "construction_labour",
    table: "employees",
    migration: "20261222130100_construction_labour_additional_roles",
  },
] as const;

function statementsOf(migration: string): string[] {
  return readFileSync(join(MIGRATIONS, migration, "migration.sql"), "utf8")
    .split("\n")
    .filter((line) => !line.trim().startsWith("--"))
    .join("\n")
    .split(";")
    .map((statement) => statement.trim())
    .filter((statement) => statement !== "");
}

/** An active member on Site Engineer, with their Employee. */
async function siteEngineer() {
  const company = await newCompany();
  const { workspaceId, ownerId } = company;
  const roleId = await seededRoleId(workspaceId, "Site Engineer");
  const userId = randomUUID();
  const memberId = randomUUID();
  await prisma.constructionOrganizationTeamMember.create({
    data: {
      id: memberId,
      workspaceId,
      userId,
      name: "Prabhu Saravanan",
      email: `${memberId}@example.test`,
      roleId,
      status: "active",
      createdBy: ownerId,
      updatedBy: ownerId,
    },
  });
  const employeeId = await seedEmployee({
    workspaceId,
    roleId,
    teamMemberId: memberId,
  });
  return { ...company, roleId, userId, memberId, employeeId };
}

const ROLLED_BACK = new Error("rolled back");

/** Runs `work` in a transaction that never commits. */
async function rolledBack(
  work: (tx: Prisma.TransactionClient) => Promise<void>,
): Promise<void> {
  await prisma
    .$transaction(
      async (tx) => {
        await work(tx);
        throw ROLLED_BACK;
      },
      { timeout: 20_000 },
    )
    .catch((error: unknown) => {
      if (error !== ROLLED_BACK) throw error;
    });
}

describe("The several Roles migrations (ADR CM-0070)", () => {
  it("keeps the Role of everyone who has one, and gives them no other", async () => {
    const person = await siteEngineer();
    const ids = { team_members: person.memberId, employees: person.employeeId };
    for (const { schema, table, migration } of TABLES)
      await rolledBack(async (tx) => {
        // A copy of the table as it stood before, so no other test waits.
        const copy = `migration_test_${randomUUID().slice(0, 8)}`;
        await tx.$executeRawUnsafe(`CREATE SCHEMA "${copy}"`);
        await tx.$executeRawUnsafe(
          `CREATE TABLE "${copy}"."${table}" AS SELECT * FROM "${schema}"."${table}" WHERE id = '${ids[table]}'`,
        );
        await tx.$executeRawUnsafe(
          `ALTER TABLE "${copy}"."${table}" DROP COLUMN "additional_role_ids"`,
        );
        // `when` keeps the two reads from sharing a query plan.
        const rows = (when: "before" | "after") =>
          tx.$queryRawUnsafe<Record<string, unknown>[]>(
            `SELECT * FROM "${copy}"."${table}" /* ${when} */`,
          );
        const [before] = await rows("before");
        expect(before).toMatchObject({ role_id: person.roleId });

        for (const statement of statementsOf(migration))
          await tx.$executeRawUnsafe(statement.replaceAll(schema, copy));

        // Every other column is as it was, the Role included.
        expect(await rows("after")).toEqual([
          { ...before, additional_role_ids: [] },
        ]);
      });
  });

  it("leaves what they may do as it was: their one Role's matrix", async () => {
    const person = await siteEngineer();
    const role = await prisma.constructionOrganizationRole.findUniqueOrThrow({
      where: { id: person.roleId },
      include: { permissions: true },
    });
    const access = await loadMemberAccess(prisma, {
      workspaceId: person.workspaceId,
      userId: person.userId,
      role: "member",
    });
    expect(access.roleIds).toEqual([person.roleId]);
    expect(access.permissions.toMasks()).toEqual(
      PermissionSet.fromMasks(
        Object.fromEntries(
          role.permissions.map((grant) => [grant.menu, grant.flags]),
        ),
      ).toMasks(),
    );
    expect(can(access, "organization.team_members", "read")).toBe(false);
  });

  it("refuses the main Role among the others", async () => {
    const person = await siteEngineer();
    await expect(
      prisma.constructionLabourEmployee.update({
        where: { id: person.employeeId },
        data: { additionalRoleIds: [person.roleId] },
      }),
    ).rejects.toThrow(/employees_additional_roles_exclude_main/);
    await expect(
      prisma.constructionOrganizationTeamMember.update({
        where: { id: person.memberId },
        data: { additionalRoleIds: [person.roleId] },
      }),
    ).rejects.toThrow(/team_members_additional_roles_exclude_main/);
  });
});
