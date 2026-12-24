import { readFileSync } from "node:fs";
import { join } from "node:path";

import { prisma } from "@repo/construction-db";
import { describe, expect, it } from "vitest";

import { flagBit } from "@/src/shared-kernel/access/flags";
import { newCompany, roleWith } from "@/test/companies";

import { seedRoles } from "./role-seeds";

const MIGRATION = join(
  __dirname,
  "../../../../../packages/db/construction/prisma/migrations/20261224090000_construction_organization_feed_menu/migration.sql",
);
const FEED = "reporting.feed";

/** Runs the migration for one Company, so no other test's is touched. */
async function runMigration(workspaceId: string): Promise<void> {
  const live = `AND r."deleted_at" IS NULL`;
  const sql = readFileSync(MIGRATION, "utf8");
  if (!sql.includes(live))
    throw new Error("The migration changed shape; update this test");
  await prisma.$executeRawUnsafe(
    sql.replace(live, `${live} AND r."workspace_id" = '${workspaceId}'`),
  );
}

/** The names of the Company's Roles with Feed View. */
async function withFeed(workspaceId: string): Promise<string[]> {
  const roles = await prisma.constructionOrganizationRole.findMany({
    where: { workspaceId, permissions: { some: { menu: FEED } } },
    include: { permissions: { where: { menu: FEED } } },
    orderBy: { name: "asc" },
  });
  for (const role of roles)
    expect(role.permissions[0]?.flags).toBe(flagBit("read"));
  return roles.map((role) => role.name);
}

/** Each Role's `updatedAt`, which a save must send back unchanged. */
async function versions(workspaceId: string): Promise<Map<string, number>> {
  const roles = await prisma.constructionOrganizationRole.findMany({
    where: { workspaceId },
    orderBy: { name: "asc" },
  });
  return new Map(roles.map((role) => [role.name, role.updatedAt.getTime()]));
}

function changedRoles(
  before: ReadonlyMap<string, number>,
  after: ReadonlyMap<string, number>,
): string[] {
  return [...after]
    .filter(([name, at]) => before.get(name) !== at)
    .map(([name]) => name);
}

describe("Feed grant migration (ADR CM-0080 §2)", () => {
  it("gives Feed View to every live Role with Project View, a Company's own too", async () => {
    const { workspaceId, ownerId } = await newCompany();
    const seeded = await withFeed(workspaceId);
    expect(seeded).toEqual(
      seedRoles({ workspaceId, by: ownerId, now: new Date() })
        .filter((role) => role.permissions.has("projects.project", "read"))
        .map((role) => role.name)
        .sort(),
    );
    await roleWith(
      workspaceId,
      ownerId,
      { "projects.project": ["read"] },
      "Zone Head",
    );
    await roleWith(
      workspaceId,
      ownerId,
      { "projects.project": ["create"], "masters.tags": ["read"] },
      "Tag Clerk",
    );
    const gone = await roleWith(
      workspaceId,
      ownerId,
      { "projects.project": ["read"] },
      "Zone Old",
    );
    await prisma.constructionOrganizationRole.update({
      where: { id: gone },
      data: { deletedAt: new Date() },
    });
    // As before the Feed.
    await prisma.constructionOrganizationRoleMenuPermission.deleteMany({
      where: { workspaceId, menu: FEED },
    });
    expect(await withFeed(workspaceId)).toEqual([]);

    const before = await versions(workspaceId);
    await runMigration(workspaceId);
    expect(await withFeed(workspaceId)).toEqual([...seeded, "Zone Head"]);
    // A Role form opened before the migration is refused as stale; it would
    // save the matrix without Feed. Other Roles' forms still save.
    const after = await versions(workspaceId);
    expect(changedRoles(before, after)).toEqual([...seeded, "Zone Head"]);

    await runMigration(workspaceId);
    expect(await withFeed(workspaceId)).toEqual([...seeded, "Zone Head"]);
    expect(await versions(workspaceId)).toEqual(after);
  });
});
