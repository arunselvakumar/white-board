import { randomUUID } from "node:crypto";

import { companies } from "@repo/auth/construction/server";
import { prisma } from "@repo/construction-db";
import { describe, expect, it } from "vitest";

import { createCompanyHandlers } from "./create-company-handlers";
import { createRoleHandlers } from "./create-role-handlers";
import { seedRoles } from "./role-seeds";

async function newUser(): Promise<string> {
  const id = randomUUID();
  await prisma.identityUser.create({
    data: {
      id,
      name: "Arun Selva Kumar",
      email: `${id}@example.test`,
      emailVerified: true,
    },
  });
  return id;
}

describe("createCompany on Postgres (CM-104)", () => {
  it("creates the Workspace, Owner membership, profile and audit event, and no subscription", async () => {
    const userId = await newUser();
    const handlers = createCompanyHandlers();
    const created = await handlers.create.execute({
      name: "Anugraha Engineers",
      country: "IN",
      gstin: "33AAPFA0939F1ZM",
      pan: "AAPFA0939F",
      userId,
      userName: "Arun Selva Kumar",
      userMobile: null,
      userEmail: `${userId}@example.test`,
    });

    await expect(companies.listForUser(userId)).resolves.toEqual([
      { id: created.workspaceId, name: "Anugraha Engineers", role: "owner" },
    ]);
    await expect(
      prisma.constructionOrganizationCompanyProfile.findUnique({
        where: { workspaceId: created.workspaceId },
      }),
    ).resolves.toMatchObject({
      name: "Anugraha Engineers",
      gstin: "33AAPFA0939F1ZM",
      currency: "INR",
      isIndian: true,
    });
    await expect(
      prisma.constructionOrganizationSubscription.findUnique({
        where: { workspaceId: created.workspaceId },
      }),
    ).resolves.toBeNull();
    await expect(
      prisma.constructionOrganizationAuditEvent.count({
        where: { workspaceId: created.workspaceId, action: "company.created" },
      }),
    ).resolves.toBe(1);
  });

  it("gives the Company its own copy of the eleven seed Roles and the Owner Role (ADR CM-0030 §5, CM-0062 §3)", async () => {
    const userId = await newUser();
    const { workspaceId } = await createCompanyHandlers().create.execute({
      name: "Anugraha Engineers",
      country: "IN",
      userId,
      userName: "Arun Selva Kumar",
      userMobile: null,
      userEmail: `${userId}@example.test`,
    });
    const stored = await createRoleHandlers().list(workspaceId);
    const seeds = seedRoles({ workspaceId, by: userId, now: new Date() });
    expect(stored).toHaveLength(12);
    for (const seed of seeds)
      expect(
        stored.find((role) => role.name === seed.name),
        seed.name,
      ).toMatchObject({
        isSeed: true,
        description: seed.description,
        permissions: seed.permissions.toGrants(),
        isOwner: false,
        employeeCount: 0,
      });
    // Site Engineer and Vendor start under Human Resources (ADR CM-0054),
    // Labour under Project and Execution (ADR CM-0065); the others under
    // no Department.
    const departmentOf = Object.fromEntries(
      stored.map((role) => [role.name, role.department?.name ?? null]),
    );
    expect(departmentOf).toMatchObject({
      "Site Engineer": "Project and Execution",
      Labour: "Project and Execution",
      Vendor: "Human Resources",
      Admin: null,
      "HRMS Staff": null,
      Owner: "Management",
    });
    expect(stored.find((role) => role.isOwner)).toMatchObject({
      name: "Owner",
      isSeed: true,
      permissions: {},
      employeeCount: 1,
    });
    expect(departmentOf).not.toHaveProperty("Site Supervisor");
    // The Owner has no Role: they can do everything.
    await expect(
      prisma.constructionOrganizationTeamMember.findFirstOrThrow({
        where: { workspaceId, isOwner: true },
      }),
    ).resolves.toMatchObject({ roleId: null });
  });

  it("makes the Owner's Employee with their sign-in, in the same transaction (ADR CM-0062 §4)", async () => {
    const userId = await newUser();
    const mobile = `+9198${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
    const { workspaceId } = await createCompanyHandlers().create.execute({
      name: "Anugraha Engineers",
      country: "IN",
      userId,
      userName: "Arun Selva Kumar",
      userMobile: mobile,
      userEmail: `${userId}@example.test`,
    });
    const member =
      await prisma.constructionOrganizationTeamMember.findFirstOrThrow({
        where: { workspaceId, isOwner: true },
      });
    const ownerRole =
      await prisma.constructionOrganizationRole.findFirstOrThrow({
        where: { workspaceId, isOwner: true, deletedAt: null },
        include: { department: true },
      });
    expect(ownerRole.department).toMatchObject({
      name: "Management",
      isSystem: true,
    });
    const employees = await prisma.constructionLabourEmployee.findMany({
      where: { workspaceId, deletedAt: null },
    });
    expect(employees).toHaveLength(1);
    const today = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
    }).format(new Date());
    expect(employees[0]).toMatchObject({
      name: "Arun Selva Kumar",
      mobile,
      email: `${userId}@example.test`,
      roleId: ownerRole.id,
      teamMemberId: member.id,
      wageType: "monthly",
      wagePerMonth: 0,
      overtimeWagePerHour: 0,
      weeklyHolidays: [0],
      isActive: true,
    });
    expect(employees[0]?.joiningDate.toISOString().slice(0, 10)).toBe(today);
    expect(String(employees[0]?.workingHoursPerDay)).toBe("8");
    // The Owner's own sign-in keeps no Role.
    expect(member.roleId).toBeNull();
    await expect(
      prisma.constructionOrganizationAuditEvent.count({
        where: { workspaceId, action: "employee.created" },
      }),
    ).resolves.toBe(1);
  });

  it("lets one User own several Companies", async () => {
    const userId = await newUser();
    const handlers = createCompanyHandlers();
    const input = {
      country: "IN",
      userId,
      userName: "Arun Selva Kumar",
      userMobile: null,
      userEmail: `${userId}@example.test`,
    };
    await handlers.create.execute({ ...input, name: "Anugraha Engineers" });
    await handlers.create.execute({ ...input, name: "Anugraha Land" });
    await expect(companies.listForUser(userId)).resolves.toHaveLength(2);
  });

  it("removes the Workspace when the profile cannot be written", async () => {
    const userId = await newUser();
    const failing = createCompanyHandlers({
      prisma: new Proxy(prisma, {
        get(target, property, receiver) {
          if (property === "$transaction")
            return () => Promise.reject(new Error("db down"));
          return Reflect.get(target, property, receiver) as unknown;
        },
      }),
    });
    await expect(
      failing.create.execute({
        name: "Half Made",
        country: "IN",
        userId,
        userName: "Arun Selva Kumar",
        userMobile: null,
        userEmail: `${userId}@example.test`,
      }),
    ).rejects.toThrow("db down");
    await expect(companies.listForUser(userId)).resolves.toEqual([]);
  });
});
