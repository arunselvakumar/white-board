import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { prisma } from "@repo/construction-db";
import { describe, expect, it } from "vitest";

import { PROJECT_AND_EXECUTION_DEPARTMENT } from "../domain/department";
import { createCompanyHandlers } from "./create-company-handlers";
import { LABOUR_ROLE, SITE_ENGINEER_ROLE } from "./role-seeds";

const MIGRATION = join(
  __dirname,
  "../../../../../packages/db/construction/prisma/migrations/20261221120000_construction_organization_project_and_execution/migration.sql",
);

async function newCompany(name: string): Promise<string> {
  const userId = randomUUID();
  await prisma.identityUser.create({
    data: {
      id: userId,
      name: "Arun Selva Kumar",
      email: `${userId}@example.test`,
      emailVerified: true,
    },
  });
  const { workspaceId } = await createCompanyHandlers().create.execute({
    name,
    country: "IN",
    userId,
    userName: "Arun Selva Kumar",
    userMobile: null,
    userEmail: `${userId}@example.test`,
  });
  return workspaceId;
}

async function department(workspaceId: string, name: string) {
  return prisma.constructionOrganizationDepartment.findFirstOrThrow({
    where: { workspaceId, name, deletedAt: null },
  });
}

async function labour(workspaceId: string) {
  return prisma.constructionOrganizationRole.findFirstOrThrow({
    where: { workspaceId, name: LABOUR_ROLE, isSeed: true, deletedAt: null },
    include: { department: true },
  });
}

/**
 * A Company as it stood before ADR CM-0065: no Project and Execution
 * Department, and the default Labour and Site Engineer Roles under Human
 * Resources.
 */
async function asBefore(workspaceId: string): Promise<void> {
  const hr = await department(workspaceId, "Human Resources");
  await prisma.constructionOrganizationRole.updateMany({
    where: {
      workspaceId,
      name: { in: [LABOUR_ROLE, SITE_ENGINEER_ROLE] },
      isSeed: true,
    },
    data: { departmentId: hr.id },
  });
  await prisma.constructionOrganizationDepartment.deleteMany({
    where: { workspaceId, name: PROJECT_AND_EXECUTION_DEPARTMENT },
  });
}

/**
 * The migration's statements, limited to these Companies so that other
 * tests' Companies are not touched while it runs.
 */
function statementsFor(workspaceIds: readonly string[]): string[] {
  const list = workspaceIds.map((id) => `'${id}'`).join(", ");
  const companies = `SELECT DISTINCT "workspace_id" FROM "construction_organization"."team_members";`;
  const sql = readFileSync(MIGRATION, "utf8");
  if (!sql.includes(companies))
    throw new Error("The migration changed shape; update this test");
  return sql
    .replace(
      companies,
      `SELECT DISTINCT "workspace_id" FROM "construction_organization"."team_members" WHERE "workspace_id" IN (${list});`,
    )
    .replace(/"migration_/g, `"migration_test_`)
    .split(/;\s*\n/)
    .map((statement) =>
      statement
        .split("\n")
        .filter((line) => !line.trim().startsWith("--"))
        .join("\n")
        .trim(),
    )
    .filter((statement) => statement !== "");
}

async function runMigration(workspaceIds: readonly string[]): Promise<void> {
  await prisma.$transaction(async (tx) => {
    for (const statement of statementsFor(workspaceIds))
      await tx.$executeRawUnsafe(statement);
  });
}

describe("Project and Execution migration on Postgres (ADR CM-0065)", () => {
  it("adds Project and Execution and moves the default Labour Role under it, audited", async () => {
    const workspaceId = await newCompany("Anugraha Engineers");
    await asBefore(workspaceId);
    const hr = await department(workspaceId, "Human Resources");

    await runMigration([workspaceId]);
    await runMigration([workspaceId]);

    // Run twice, still one.
    const made = await prisma.constructionOrganizationDepartment.findMany({
      where: { workspaceId, name: PROJECT_AND_EXECUTION_DEPARTMENT },
    });
    expect(made).toEqual([
      expect.objectContaining({ isSystem: true, createdBy: "system" }),
    ]);
    const pe = made[0];
    await expect(
      prisma.constructionOrganizationAuditEvent.count({
        where: { workspaceId, action: "department.created", entityId: pe?.id },
      }),
    ).resolves.toBe(1);

    const role = await labour(workspaceId);
    expect(role).toMatchObject({
      departmentId: pe?.id,
      updatedBy: "system",
    });
    const audits = await prisma.constructionOrganizationAuditEvent.findMany({
      where: { workspaceId, action: "role.updated", entityId: role.id },
    });
    expect(audits).toEqual([
      expect.objectContaining({
        before: { departmentId: hr.id },
        after: { departmentId: pe?.id },
      }),
    ]);
  });

  it("keeps a Company's own Project and Execution, marked system, and leaves a Labour Role moved elsewhere", async () => {
    const workspaceId = await newCompany("Sri Balaji Builders");
    await asBefore(workspaceId);
    const own = await prisma.constructionOrganizationDepartment.create({
      data: {
        id: randomUUID(),
        workspaceId,
        name: "PROJECT AND EXECUTION",
        createdBy: "user-1",
        updatedBy: "user-1",
      },
    });
    const marketing = await department(workspaceId, "Marketing");
    await prisma.constructionOrganizationRole.updateMany({
      where: { workspaceId, name: LABOUR_ROLE, isSeed: true },
      data: { departmentId: marketing.id },
    });

    await runMigration([workspaceId]);

    const departments =
      await prisma.constructionOrganizationDepartment.findMany({
        where: {
          workspaceId,
          name: {
            equals: PROJECT_AND_EXECUTION_DEPARTMENT,
            mode: "insensitive",
          },
        },
      });
    expect(departments).toEqual([
      expect.objectContaining({ id: own.id, isSystem: true }),
    ]);
    await expect(
      prisma.constructionOrganizationAuditEvent.findFirstOrThrow({
        where: { workspaceId, action: "department.renamed", entityId: own.id },
      }),
    ).resolves.toMatchObject({
      before: { isSystem: false },
      after: { isSystem: true },
    });
    await expect(labour(workspaceId)).resolves.toMatchObject({
      departmentId: marketing.id,
    });
  });

  it("starts a new Company with Labour under Project and Execution", async () => {
    const workspaceId = await newCompany("Kaveri Steel");
    await expect(labour(workspaceId)).resolves.toMatchObject({
      department: { name: PROJECT_AND_EXECUTION_DEPARTMENT, isSystem: true },
    });
  });
});
