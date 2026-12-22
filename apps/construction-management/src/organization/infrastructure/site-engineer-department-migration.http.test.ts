import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { prisma } from "@repo/construction-db";
import { describe, expect, it } from "vitest";

import { PROJECT_AND_EXECUTION_DEPARTMENT } from "../domain/department";
import { createCompanyHandlers } from "./create-company-handlers";
import { SITE_ENGINEER_ROLE } from "./role-seeds";

const MIGRATION = join(
  __dirname,
  "../../../../../packages/db/construction/prisma/migrations/20261222090000_construction_organization_site_engineer_department/migration.sql",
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

async function siteEngineer(workspaceId: string) {
  return prisma.constructionOrganizationRole.findFirstOrThrow({
    where: {
      workspaceId,
      name: SITE_ENGINEER_ROLE,
      isSeed: true,
      deletedAt: null,
    },
    include: { department: true },
  });
}

async function putUnder(
  workspaceId: string,
  departmentId: string | null,
): Promise<void> {
  await prisma.constructionOrganizationRole.updateMany({
    where: { workspaceId, name: SITE_ENGINEER_ROLE, isSeed: true },
    data: { departmentId },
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
    .replace(/"migration_/g, `"migration_se_test_`)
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

describe("Site Engineer Department migration on Postgres (ADR CM-0067)", () => {
  it("moves the default Site Engineer Role from Human Resources to Project and Execution once, audited", async () => {
    const workspaceId = await newCompany("Anugraha Engineers");
    const hr = await department(workspaceId, "Human Resources");
    const pe = await department(workspaceId, PROJECT_AND_EXECUTION_DEPARTMENT);
    await putUnder(workspaceId, hr.id);

    await runMigration([workspaceId]);
    await runMigration([workspaceId]);

    const role = await siteEngineer(workspaceId);
    expect(role).toMatchObject({ departmentId: pe.id, updatedBy: "system" });
    const audits = await prisma.constructionOrganizationAuditEvent.findMany({
      where: { workspaceId, action: "role.updated", entityId: role.id },
    });
    expect(audits).toEqual([
      expect.objectContaining({
        before: { departmentId: hr.id },
        after: { departmentId: pe.id },
      }),
    ]);
  });

  it("leaves a Site Engineer Role an admin moved to another Department, or to none", async () => {
    const [elsewhere, none] = await Promise.all([
      newCompany("Sri Balaji Builders"),
      newCompany("Kaveri Steel"),
    ]);
    const marketing = await department(elsewhere, "Marketing");
    await putUnder(elsewhere, marketing.id);
    await putUnder(none, null);

    await runMigration([elsewhere, none]);

    await expect(siteEngineer(elsewhere)).resolves.toMatchObject({
      departmentId: marketing.id,
    });
    await expect(siteEngineer(none)).resolves.toMatchObject({
      departmentId: null,
    });
  });

  it("starts a new Company with Site Engineer under Project and Execution", async () => {
    const workspaceId = await newCompany("Lakshmi Constructions");
    await expect(siteEngineer(workspaceId)).resolves.toMatchObject({
      department: { name: PROJECT_AND_EXECUTION_DEPARTMENT, isSystem: true },
    });
  });
});
