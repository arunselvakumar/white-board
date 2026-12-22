import { randomUUID } from "node:crypto";

import { prisma } from "@repo/construction-db";
import { describe, expect, it } from "vitest";

import { can } from "@/src/shared-kernel/access";
import { loadMemberAccess } from "@/src/shared-kernel/access/prisma-access-reader";

import { createCompanyHandlers } from "./create-company-handlers";
import { createRoleHandlers } from "./create-role-handlers";
import { createTeamMemberHandlers } from "./create-team-member-handlers";

async function newCompany() {
  const userId = randomUUID();
  await prisma.identityUser.create({
    data: {
      id: userId,
      name: "Arun Selva Kumar",
      email: `${userId}@example.test`,
    },
  });
  const { workspaceId } = await createCompanyHandlers().create.execute({
    name: "Anugraha Engineers",
    country: "IN",
    userId,
    userName: "Arun Selva Kumar",
    userMobile: "+919800000001",
    userEmail: null,
  });
  const roles = await createRoleHandlers().list(workspaceId);
  const roleId = (name: string) =>
    roles.find((item) => item.name === name)?.id ?? "";
  return { workspaceId, userId, roleId };
}

describe("Team Members on Postgres (CM-108)", () => {
  const handlers = createTeamMemberHandlers();

  it("creates the Owner's own record with the Company", async () => {
    const { workspaceId, userId } = await newCompany();
    const page = await handlers.list({ workspaceId, limit: 10 });
    expect(page.items).toEqual([
      expect.objectContaining({
        userId,
        isOwner: true,
        status: "active",
        mobile: "+919800000001",
        role: null,
      }),
    ]);
  });

  it("invites on a Role and stores Aadhaar and PAN encrypted", async () => {
    const { workspaceId, userId, roleId } = await newCompany();
    const invited = await handlers.invite({
      workspaceId,
      by: userId,
      memberType: "normal",
      details: {
        name: "Prabhu Saravanan",
        email: "prabhu@sakthi.in",
        aadhaar: "234123412346",
        pan: "ABCPE1234F",
      },
      projectIds: ["project-a"],
      roleId: roleId("Site Engineer"),
    });
    expect(invited).toMatchObject({
      role: { id: roleId("Site Engineer"), name: "Site Engineer" },
      passwordIgnored: null,
      status: "joining_pending",
      aadhaarMasked: "XXXXXXXX2346",
      panMasked: "XXXXXX234F",
      projectIds: ["project-a"],
    });
    expect(invited.invitePath).toMatch(/^\/join\//);
    expect(invited.permissions["labour.attendance"]).toEqual([
      "create",
      "read",
      "update",
    ]);

    const row =
      await prisma.constructionOrganizationTeamMember.findUniqueOrThrow({
        where: { id: invited.id },
      });
    expect(row.aadhaarEncrypted).not.toContain("234123412346");
    expect(row.aadhaarLast4).toBe("2346");
  });

  it("never gives a member the Owner Role (ADR CM-0062 §3)", async () => {
    const { workspaceId, userId, roleId } = await newCompany();
    await expect(
      handlers.invite({
        workspaceId,
        by: userId,
        memberType: "normal",
        details: { name: "Prabhu Saravanan", email: "prabhu@owner.in" },
        roleId: roleId("Owner"),
      }),
    ).rejects.toMatchObject({ code: "OWNER_ROLE" });
    const member = await handlers.invite({
      workspaceId,
      by: userId,
      memberType: "normal",
      details: { name: "Prabhu Saravanan", email: "prabhu@owner.in" },
      roleId: roleId("Site Engineer"),
    });
    await expect(
      handlers.setRoles({
        workspaceId,
        id: member.id,
        by: userId,
        roleId: roleId("Owner"),
      }),
    ).rejects.toMatchObject({ code: "OWNER_ROLE" });
  });

  it("puts an HRMS member on HRMS Staff with no projects", async () => {
    const { workspaceId, userId, roleId } = await newCompany();
    const hrms = await handlers.invite({
      workspaceId,
      by: userId,
      memberType: "hrms",
      details: {
        name: "Anitha",
        email: "anitha@p.in",
      },
      projectIds: ["project-a"],
      roleId: roleId("HRMS Staff"),
    });
    expect(hrms.projectIds).toEqual([]);
    expect(Object.keys(hrms.permissions).sort()).toEqual([
      "hrms.attendance",
      "hrms.holidays",
      "hrms.hrms",
      "hrms.leaves",
      "hrms.salaries",
    ]);
  });

  it("keeps mobiles and emails unique among live members", async () => {
    const { workspaceId, userId } = await newCompany();
    const base = {
      workspaceId,
      by: userId,
      memberType: "normal" as const,
    };
    const first = await handlers.invite({
      ...base,
      details: {
        name: "A",
        mobile: "+919800000003",
      },
    });
    await expect(
      handlers.invite({
        ...base,
        details: {
          name: "B",
          mobile: "+919800000003",
        },
      }),
    ).rejects.toMatchObject({ code: "MEMBER_MOBILE_IN_USE" });
    await handlers.remove({ workspaceId, id: first.id, by: userId });
    await expect(
      handlers.invite({
        ...base,
        details: {
          name: "B",
          mobile: "+919800000003",
        },
      }),
    ).resolves.toMatchObject({ name: "B" });
  });

  it("lists with search, status and cursor pages", async () => {
    const { workspaceId, userId } = await newCompany();
    for (const [index, name] of ["Abirami", "Bhavesh", "Chetan"].entries())
      await handlers.invite({
        workspaceId,
        by: userId,
        memberType: "normal",
        details: {
          name,
          mobile: `+91980000010${String(index)}`,
        },
      });
    const pending = await handlers.list({
      workspaceId,
      limit: 2,
      status: "joining_pending",
    });
    expect(pending.total).toBe(3);
    expect(pending.hasMore).toBe(true);
    expect(pending.items.map((item) => item.name)).toEqual([
      "Chetan",
      "Bhavesh",
    ]);
    const last = pending.items.at(-1);
    const next = await handlers.list({
      workspaceId,
      limit: 2,
      status: "joining_pending",
      after: { createdAt: last?.createdAt ?? new Date(), id: last?.id ?? "" },
    });
    expect(next.items.map((item) => item.name)).toEqual(["Abirami"]);
    const found = await handlers.list({
      workspaceId,
      limit: 10,
      search: "bhav",
    });
    expect(found.items.map((item) => item.name)).toEqual(["Bhavesh"]);
  });

  it("loads an active member's Role matrix and projects for can()", async () => {
    const { workspaceId, userId, roleId } = await newCompany();
    const invited = await handlers.invite({
      workspaceId,
      by: userId,
      memberType: "normal",
      details: {
        name: "Prabhu",
        email: "prabhu@sakthi.in",
      },
      projectIds: ["project-a"],
      roleId: roleId("Site Engineer"),
    });
    const memberUser = randomUUID();
    await prisma.constructionOrganizationTeamMember.update({
      where: { id: invited.id },
      data: { status: "active", userId: memberUser },
    });
    const access = await loadMemberAccess(prisma, {
      workspaceId,
      userId: memberUser,
      role: "member",
    });
    expect(access.roleIds).toEqual([roleId("Site Engineer")]);
    expect(
      can(access, "site_work.daily_worksheet", "create", {
        projectId: "project-a",
      }),
    ).toBe(true);
    expect(
      can(access, "site_work.daily_worksheet", "create", {
        projectId: "project-b",
      }),
    ).toBe(false);
    expect(can(access, "organization.team_members", "create")).toBe(false);
  });
});
