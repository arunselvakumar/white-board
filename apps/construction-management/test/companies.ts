import { randomUUID } from "node:crypto";

import { getCompanyAuthFromHeaders } from "@repo/auth/construction/server";
import { companyAuthStateFor } from "@repo/auth/construction/testing";
import { prisma } from "@repo/construction-db";
import { vi } from "vitest";

import { POST as createCompanyRoute } from "@/app/api/construction/organization/companies/route";
import { addMonths } from "@/src/organization/domain/subscription";
import { createCompanyHandlers } from "@/src/organization/infrastructure/create-company-handlers";
import { createRoleHandlers } from "@/src/organization/infrastructure/create-role-handlers";
import { createTeamMemberHandlers } from "@/src/organization/infrastructure/create-team-member-handlers";
import type { Flag, PermissionGrants } from "@/src/shared-kernel/access";

import { seedEmployee } from "./employees";
import { newEmail, signInByEmail, TEST_ORIGIN } from "./sessions";

// Real sessions through the auth routes (HTTP tests of routes).

/**
 * An Owner signed in by email with a fresh Company active, plus helpers
 * to call routes as that Owner.
 */
export async function ownerWithCompany(name = "Anugraha Engineers") {
  const owner = await signInByEmail();
  const created = await createCompanyRoute(
    new Request(`${TEST_ORIGIN}/api/construction/organization/companies`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie: owner.cookie },
      body: JSON.stringify({ name, country: "IN" }),
    }),
  );
  if (!created.ok)
    throw new Error(`Company creation failed: ${String(created.status)}`);
  const { id: workspaceId } = (await created.json()) as { id: string };
  const roles = await createRoleHandlers().list(workspaceId);
  /** A seed Role's id (ADR CM-0030 §5). */
  const roleId = (roleName: string) => {
    const found = roles.find((item) => item.name === roleName);
    if (found == null) throw new Error(`No Role ${roleName}`);
    return found.id;
  };
  return { ...owner, workspaceId, roleId };
}

/**
 * A Role of the Company with exactly these grants, named uniquely (ADR
 * CM-0030): what "a member with these grants" is on.
 */
export async function roleWith(
  workspaceId: string,
  ownerId: string,
  permissions: Readonly<Partial<Record<string, readonly Flag[]>>>,
  name = `Access ${randomUUID().slice(0, 8)}`,
): Promise<string> {
  const role = await createRoleHandlers().create({
    workspaceId,
    by: ownerId,
    name,
    permissions,
  });
  return role.id;
}

/**
 * A second User who joined the Company as an active `member` on a Role of
 * their own with exactly `permissions`: an Employee who signs in (ADR
 * CM-0061). Their session has the Company active.
 */
export async function memberWith(
  company: {
    workspaceId: string;
    userId: string;
  },
  permissions: PermissionGrants,
) {
  const email = newEmail();
  const roleId = await roleWith(
    company.workspaceId,
    company.userId,
    permissions,
  );
  const member = await createTeamMemberHandlers().invite({
    workspaceId: company.workspaceId,
    by: company.userId,
    memberType: "normal",
    details: {
      name: "Member",
      email,
    },
    roleId,
  });
  const employeeId = await seedEmployee({
    workspaceId: company.workspaceId,
    name: "Member",
    email,
    roleId,
    teamMemberId: member.id,
    wageType: "monthly",
    by: company.userId,
  });
  const session = await signInByEmail(email, "Member");
  await prisma.identityWorkspaceMember.create({
    data: {
      id: `member_${member.id}`,
      organizationId: company.workspaceId,
      userId: session.userId,
      role: "member",
      createdAt: new Date(),
    },
  });
  await prisma.constructionOrganizationTeamMember.update({
    where: { id: member.id },
    data: { status: "active", userId: session.userId, inviteToken: null },
  });
  await prisma.identitySession.updateMany({
    where: { userId: session.userId },
    data: { activeOrganizationId: company.workspaceId },
  });
  return { ...session, memberId: member.id, employeeId };
}

export function jsonRequest(
  url: string,
  cookie: string,
  body?: unknown,
  method = body === undefined ? "GET" : "POST",
): Request {
  return new Request(url, {
    method,
    headers: { "content-type": "application/json", cookie },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

/**
 * Puts a Company on a paid plan (Basic unless named), as if its first
 * order had been paid; a new Company has no plan and no limits. Pass a
 * past `endsAt` for an ended plan.
 */
export async function givePlan(
  workspaceId: string,
  input: { planCode?: string; endsAt?: Date } = {},
): Promise<void> {
  const now = new Date();
  await prisma.constructionOrganizationSubscription.create({
    data: {
      id: randomUUID(),
      workspaceId,
      planCode: input.planCode ?? "basic",
      startsAt: now,
      endsAt: input.endsAt ?? addMonths(now, 6),
      paidValue: 1_400_000,
    },
  });
}

// Mocked sessions over real data (track D's helpers).

/**
 * A real Company (Workspace, profile, seed Roles, the Owner's Team
 * Member) with a fresh Owner. Mobiles are random so tests never collide.
 */
export async function newCompany(name = "Anugraha Engineers"): Promise<{
  workspaceId: string;
  ownerId: string;
  ownerMobile: string;
}> {
  const ownerId = randomUUID();
  const ownerMobile = `+9198${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
  await prisma.identityUser.create({
    data: {
      id: ownerId,
      name: "Arun Selva Kumar",
      email: `${ownerId}@example.test`,
    },
  });
  const { workspaceId } = await createCompanyHandlers().create.execute({
    name,
    country: "IN",
    userId: ownerId,
    userName: "Arun Selva Kumar",
    userMobile: ownerMobile,
    userEmail: null,
  });
  return { workspaceId, ownerId, ownerMobile };
}

/**
 * An active Member of the Company on a Role of their own with exactly these
 * grants, as if they had accepted their Join Request: an Employee who
 * signs in (ADR CM-0061).
 */
export async function addMember(
  workspaceId: string,
  ownerId: string,
  permissions: Record<string, readonly Flag[]>,
  details: { aadhaar?: string; pan?: string; email?: string } = {},
): Promise<{ userId: string; memberId: string; employeeId: string }> {
  const roleId = await roleWith(workspaceId, ownerId, permissions);
  const mobile = `+9197${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
  const member = await createTeamMemberHandlers().invite({
    workspaceId,
    by: ownerId,
    memberType: "normal",
    details: {
      name: "Prabhu Saravanan",
      mobile,
      ...details,
    },
    roleId,
  });
  const employeeId = await seedEmployee({
    workspaceId,
    name: "Prabhu Saravanan",
    mobile,
    email: details.email ?? null,
    roleId,
    teamMemberId: member.id,
    wageType: "monthly",
    by: ownerId,
  });
  const userId = randomUUID();
  await prisma.constructionOrganizationTeamMember.update({
    where: { id: member.id },
    data: {
      userId,
      status: "active",
      joinedAt: new Date(),
      inviteToken: null,
    },
  });
  return { userId, memberId: member.id, employeeId };
}

/**
 * Signs requests in as this User in this Company. The test file must mock
 * `getCompanyAuthFromHeaders` from `@repo/auth/construction/server`.
 */
export function actAs(input: {
  userId: string | null;
  workspaceId: string | null;
  role?: "owner" | "member";
}): void {
  vi.mocked(getCompanyAuthFromHeaders).mockResolvedValue(
    companyAuthStateFor(input),
  );
}

/**
 * A live Project of the Company (CM-204), written straight to
 * `construction_projects.projects` for tests that only need its id.
 */
export async function addProject(
  workspaceId: string,
  by: string,
  name = `Project ${randomUUID().slice(0, 8)}`,
): Promise<string> {
  const id = randomUUID();
  const now = new Date();
  await prisma.constructionProjectsProject.create({
    data: {
      id,
      workspaceId,
      name,
      createdAt: now,
      updatedAt: now,
      createdBy: by,
      updatedBy: by,
    },
  });
  return id;
}
