import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { prisma } from "@repo/construction-db";
import { describe, expect, it } from "vitest";

import { newCompany } from "@/test/companies";
import { seedEmployee } from "@/test/employees";

const MIGRATION = join(
  __dirname,
  "../../../../../packages/db/construction/prisma/migrations",
  "20261223130000_construction_labour_employee_leaving_date/migration.sql",
);

/**
 * The statement that fills leaving dates in, for one Company only: other
 * test files share the database. The column is there already.
 */
function backfill(workspaceId: string): string {
  const found = readFileSync(MIGRATION, "utf8")
    .split(";")
    .map((statement) => statement.trim())
    .find((statement) => statement.startsWith("UPDATE"));
  if (found == null) throw new Error("no UPDATE in the migration");
  return `${found} AND e."workspace_id" = '${workspaceId}'`;
}

const ROLLED_BACK = new Error("rolled back");

describe("The leaving date migration (ADR CM-0075)", () => {
  it("dates everyone Inactive from when they were last marked so", async () => {
    const { workspaceId, ownerId } = await newCompany();
    const seed = async (
      joiningDate: string,
      isActive: boolean,
      deactivatedAt: string[],
    ) => {
      const id = await seedEmployee({ workspaceId, joiningDate, isActive });
      await prisma.constructionOrganizationAuditEvent.createMany({
        data: deactivatedAt.map((at) => ({
          id: randomUUID(),
          workspaceId,
          actorUserId: ownerId,
          action: "employee.deactivated",
          entityType: "employee",
          entityId: id,
          occurredAt: new Date(at),
        })),
      });
      return id;
    };
    // 20:00 UTC is the next day in India.
    const left = await seed("2026-01-01", false, [
      "2026-02-01T06:00:00Z",
      "2026-05-09T20:00:00Z",
    ]);
    const joinsLater = await seed("2026-06-01", false, [
      "2026-05-01T06:00:00Z",
    ]);
    const unknown = await seed("2026-01-01", false, []);
    const cameBack = await seed("2026-01-01", true, ["2026-02-01T06:00:00Z"]);

    const dates = new Map<string, string | null>();
    await prisma
      .$transaction(
        async (tx) => {
          await tx.$executeRawUnsafe(backfill(workspaceId));
          for (const row of await tx.constructionLabourEmployee.findMany({
            where: { workspaceId },
            select: { id: true, leavingDate: true },
          }))
            dates.set(
              row.id,
              row.leavingDate?.toISOString().slice(0, 10) ?? null,
            );
          throw ROLLED_BACK;
        },
        { timeout: 20_000 },
      )
      .catch((error: unknown) => {
        if (error !== ROLLED_BACK) throw error;
      });
    expect(dates.get(left)).toBe("2026-05-10");
    expect(dates.get(joinsLater)).toBe("2026-06-01");
    expect(dates.get(unknown)).toBeNull();
    expect(dates.get(cameBack)).toBeNull();
  });
});
