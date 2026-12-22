import { prisma } from "@repo/construction-db";
import ExcelJS from "exceljs";
import { StatusCodes } from "http-status-codes";
import { describe, expect, it } from "vitest";

import { GET as attendanceRegister } from "@/app/api/construction/labour/attendance/labour/company/register/route";
import { POST as deleteRole } from "@/app/api/construction/organization/roles/[id]/delete/route";
import { GET as listRoles } from "@/app/api/construction/organization/roles/route";
import { can, type Flag } from "@/src/shared-kernel/access";
import { notificationRecipients } from "@/src/shared-kernel/access/notification-recipients";
import { loadMemberAccess } from "@/src/shared-kernel/access/prisma-access-reader";
import { loadBackdatedActor } from "@/src/shared-kernel/backdated-policy-reader";
import { newId } from "@/src/shared-kernel/ids";
import {
  jsonRequest,
  memberWith,
  ownerWithCompany,
  roleWith,
} from "@/test/companies";
import { seededRoleId } from "@/test/employees";
import { newEmail, signInByEmail, TEST_ORIGIN } from "@/test/sessions";

import { POST as updateEmployee } from "./[id]/update/route";
import { GET as exportEmployees } from "./export/route";
import { GET as listEmployees, POST as createEmployee } from "./route";

const API = `${TEST_ORIGIN}/api/construction`;
const BASE = `${API}/labour/employees`;

type Company = Awaited<ReturnType<typeof ownerWithCompany>>;
type Ref = { id: string; name: string };

type Employee = {
  id: string;
  name: string;
  email: string | null;
  joiningDate: string;
  role: Ref;
  department: Ref | null;
  additionalRoles: (Ref & { department: Ref | null })[];
  signIn: { memberId: string } | null;
  updatedAt: string;
};

type ErrorBody = { code: string; details?: unknown };

function params(id: string) {
  return { params: Promise.resolve({ id }) };
}

async function json<T>(response: Response): Promise<T> {
  return (await response.json()) as T;
}

/** A Role under a Department of its own, with exactly these grants. */
async function roleUnder(
  company: Company,
  name: string,
  permissions: Partial<Record<string, readonly Flag[]>> = {},
): Promise<{ id: string; name: string; department: Ref }> {
  const department = { id: newId(), name: `${name} Department` };
  await prisma.constructionOrganizationDepartment.create({
    data: {
      ...department,
      workspaceId: company.workspaceId,
      createdBy: "test",
      updatedBy: "test",
    },
  });
  const id = await roleWith(
    company.workspaceId,
    company.userId,
    permissions,
    name,
  );
  await prisma.constructionOrganizationRole.update({
    where: { id },
    data: { departmentId: department.id },
  });
  return { id, name, department };
}

function create(cookie: string, body: Record<string, unknown>) {
  return createEmployee(
    jsonRequest(BASE, cookie, {
      name: "Prabhu Saravanan",
      joiningDate: "2026-09-01",
      wageType: "daily",
      wagePerDay: 70_000,
      overtimeWagePerHour: 10_000,
      ...body,
    }),
  );
}

async function created(cookie: string, body: Record<string, unknown>) {
  const response = await create(cookie, body);
  expect(response.status).toBe(StatusCodes.CREATED);
  return json<Employee>(response);
}

function update(
  cookie: string,
  employee: Employee,
  body: Record<string, unknown>,
) {
  return updateEmployee(
    jsonRequest(`${BASE}/${employee.id}/update`, cookie, {
      name: employee.name,
      email: employee.email,
      roleId: employee.role.id,
      joiningDate: employee.joiningDate,
      wageType: "daily",
      expectedUpdatedAt: employee.updatedAt,
      ...body,
    }),
    params(employee.id),
  );
}

async function updated(
  cookie: string,
  employee: Employee,
  body: Record<string, unknown>,
) {
  const response = await update(cookie, employee, body);
  expect(response.status).toBe(StatusCodes.OK);
  return json<Employee>(response);
}

async function refused(
  response: Response,
  status: StatusCodes,
): Promise<ErrorBody> {
  expect(response.status).toBe(status);
  return json<ErrorBody>(response);
}

async function namesIn(cookie: string, query: string): Promise<string[]> {
  const response = await listEmployees(jsonRequest(`${BASE}?${query}`, cookie));
  expect(response.status).toBe(StatusCodes.OK);
  return (await json<{ items: Employee[] }>(response)).items
    .map((item) => item.name)
    .sort();
}

/** The User who signs in with this Employee's email, as an active member. */
async function joined(employee: Employee): Promise<string> {
  const { userId } = await signInByEmail(employee.email ?? "", employee.name);
  await prisma.constructionOrganizationTeamMember.update({
    where: { id: employee.signIn?.memberId ?? "" },
    data: { status: "active", userId, inviteToken: null },
  });
  return userId;
}

function accessOf(company: Company, userId: string) {
  return loadMemberAccess(prisma, {
    workspaceId: company.workspaceId,
    userId,
    role: "member",
  });
}

const INVITED = { canSignIn: true, method: "invite" };

describe("An Employee with several Roles (ADR CM-0070)", () => {
  it("keeps the main Role and the others, and the sign-in may do what any of them allows", async () => {
    const company = await ownerWithCompany();
    const safety = await roleUnder(company, "Safety Engineer", {
      "masters.labours": ["read"],
      "hrms.leaves": ["read", "notification"],
    });
    const site = await roleUnder(company, "Site Lead", {
      "hrms.leaves": ["create"],
    });
    const employee = await created(company.cookie, {
      email: newEmail(),
      roleId: safety.id,
      // The main Role and a repeat are kept once.
      additionalRoleIds: [site.id, safety.id, site.id],
      signIn: INVITED,
    });
    expect(employee).toMatchObject({
      role: { id: safety.id, name: "Safety Engineer" },
      department: safety.department,
      additionalRoles: [
        { id: site.id, name: "Site Lead", department: site.department },
      ],
    });

    const userId = await joined(employee);
    const both = await accessOf(company, userId);
    expect(both.roleIds).toEqual([safety.id, site.id]);
    expect(both.permissions.toGrants()).toEqual({
      "masters.labours": ["read"],
      "hrms.leaves": ["create", "read", "notification"],
    });
    // One Role gives the notification and the other the entry.
    await expect(
      notificationRecipients(prisma, {
        workspaceId: company.workspaceId,
        menu: "hrms.leaves",
        flag: "create",
        among: [userId],
      }),
    ).resolves.toEqual([userId]);
    await expect(
      loadBackdatedActor(prisma, {
        workspaceId: company.workspaceId,
        userId,
        role: "member",
      }),
    ).resolves.toEqual({ roleIds: [safety.id, site.id], isOwner: false });

    // An edit that does not name the others keeps them.
    const renamed = await updated(company.cookie, employee, {
      name: "Prabhu S",
    });
    expect(renamed.additionalRoles.map((role) => role.id)).toEqual([site.id]);

    // The other becomes the main one, with nothing besides it.
    const moved = await updated(company.cookie, renamed, {
      roleId: site.id,
      additionalRoleIds: [],
    });
    expect(moved).toMatchObject({
      role: { id: site.id },
      department: site.department,
      additionalRoles: [],
    });
    const one = await accessOf(company, userId);
    expect(one.permissions.toGrants()).toEqual({
      "hrms.leaves": ["create"],
    });
  });

  it("changes only the Roles besides the main one, sign-in included", async () => {
    const company = await ownerWithCompany();
    const labour = await seededRoleId(company.workspaceId);
    const keys = await roleUnder(company, "Key Holder", {
      "masters.labours": ["read"],
    });
    const employee = await created(company.cookie, {
      email: newEmail(),
      roleId: labour,
      signIn: INVITED,
    });
    expect(employee.additionalRoles).toEqual([]);
    const userId = await joined(employee);
    expect(
      can(await accessOf(company, userId), "masters.labours", "read"),
    ).toBe(false);

    const given = await updated(company.cookie, employee, {
      additionalRoleIds: [keys.id],
    });
    expect(given.role.id).toBe(labour);
    expect(
      can(await accessOf(company, userId), "masters.labours", "read"),
    ).toBe(true);
    const taken = await updated(company.cookie, given, {
      additionalRoleIds: [],
    });
    expect(taken.additionalRoles).toEqual([]);
    expect(
      can(await accessOf(company, userId), "masters.labours", "read"),
    ).toBe(false);
  });

  it("is found under every Role and Department, counts on each Role, and holds each from being deleted", async () => {
    const company = await ownerWithCompany();
    const safety = await roleUnder(company, "Safety Engineer");
    const site = await roleUnder(company, "Site Lead");
    const store = await roleUnder(company, "Store Lead");
    await created(company.cookie, {
      name: "Both",
      roleId: safety.id,
      additionalRoleIds: [site.id],
    });
    await created(company.cookie, { name: "Site only", roleId: site.id });
    await created(company.cookie, { name: "Store only", roleId: store.id });

    expect(await namesIn(company.cookie, `roleId=${safety.id}`)).toEqual([
      "Both",
    ]);
    const onSite = ["Both", "Site only"];
    expect(await namesIn(company.cookie, `roleId=${site.id}`)).toEqual(onSite);
    expect(
      await namesIn(company.cookie, `departmentId=${site.department.id}`),
    ).toEqual(onSite);

    const roles = await json<{
      items: { id: string; employeeCount: number }[];
    }>(
      await listRoles(jsonRequest(`${API}/organization/roles`, company.cookie)),
    );
    const countOf = (id: string) =>
      roles.items.find((role) => role.id === id)?.employeeCount;
    expect([safety, site, store].map((role) => countOf(role.id))).toEqual([
      1, 2, 1,
    ]);
    await prisma.constructionLabourEmployee.updateMany({
      where: { workspaceId: company.workspaceId, name: "Site only" },
      data: { deletedAt: new Date() },
    });
    // Only someone's second Role now.
    expect(
      await refused(
        await deleteRole(
          jsonRequest(
            `${API}/organization/roles/${site.id}/delete`,
            company.cookie,
            {},
          ),
          params(site.id),
        ),
        StatusCodes.CONFLICT,
      ),
    ).toMatchObject({ code: "ROLE_IN_USE", details: { employeeCount: 1 } });

    // The attendance list: any Department finds them, once, on the main Role.
    const register = async (departmentId: string) =>
      json<{
        items: { name: string; role: Ref | null }[];
        departments: Ref[];
      }>(
        await attendanceRegister(
          jsonRequest(
            `${API}/labour/attendance/labour/company/register?from=2026-09-02&to=2026-09-02&departmentId=${departmentId}`,
            company.cookie,
          ),
        ),
      );
    const listed = await register(site.department.id);
    expect(listed.items.map((row) => [row.name, row.role?.name])).toEqual([
      ["Both", "Safety Engineer"],
    ]);
    expect(listed.departments).toContainEqual(site.department);

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(
      await (
        await exportEmployees(
          jsonRequest(`${BASE}/export?roleId=${safety.id}`, company.cookie),
        )
      ).arrayBuffer(),
    );
    const sheet = workbook.getWorksheet("Employees");
    const headers: string[] = [];
    sheet?.getRow(1).eachCell((cell) => headers.push(cell.text));
    const cell = (header: string) =>
      sheet?.getRow(2).getCell(headers.indexOf(header) + 1).value;
    expect(cell("Role")).toBe("Safety Engineer");
    expect(cell("Other Roles")).toBe("Site Lead");
  });

  it("refuses a Role that is not there, the Owner Role, and any besides the Owner's", async () => {
    const company = await ownerWithCompany();
    const labour = await seededRoleId(company.workspaceId);
    const ownerRole = await seededRoleId(company.workspaceId, "Owner");
    const missing = newId();
    for (const [roleId, code] of [
      [missing, "EMPLOYEE_ROLE_NOT_FOUND"],
      [ownerRole, "OWNER_ROLE"],
    ] as const)
      expect(
        await refused(
          await create(company.cookie, {
            roleId: labour,
            additionalRoleIds: [roleId],
          }),
          StatusCodes.BAD_REQUEST,
        ),
      ).toMatchObject({
        code,
        details: { field: "additionalRoleIds", roleId },
      });

    const owner = await prisma.constructionLabourEmployee.findFirstOrThrow({
      where: { workspaceId: company.workspaceId, roleId: ownerRole },
    });
    const response = await updateEmployee(
      jsonRequest(`${BASE}/${owner.id}/update`, company.cookie, {
        name: owner.name,
        email: owner.email,
        mobile: owner.mobile,
        roleId: ownerRole,
        additionalRoleIds: [labour],
        joiningDate: owner.joiningDate.toISOString().slice(0, 10),
        wageType: owner.wageType,
        expectedUpdatedAt: owner.updatedAt.toISOString(),
      }),
      params(owner.id),
    );
    expect(await refused(response, StatusCodes.FORBIDDEN)).toMatchObject({
      code: "OWNER_EMPLOYEE",
    });
  });

  it("gives nobody more than the giver holds, and nobody themselves another Role", async () => {
    const company = await ownerWithCompany();
    const plain = await roleUnder(company, "Reader", {
      "masters.labours": ["read"],
    });
    const strong = await roleUnder(company, "Admin Lead", {
      "organization.team_members": ["read", "update"],
    });
    const clerk = await memberWith(company, {
      "masters.labours": ["create", "read", "update"],
    });
    const email = newEmail();
    const both = { roleId: plain.id, additionalRoleIds: [strong.id] };
    expect(
      await refused(
        await create(clerk.cookie, { email, ...both, signIn: INVITED }),
        StatusCodes.FORBIDDEN,
      ),
    ).toMatchObject({ code: "CANNOT_GRANT" });

    const employee = await created(clerk.cookie, {
      email,
      roleId: plain.id,
      signIn: INVITED,
    });
    expect(
      await refused(
        await update(clerk.cookie, employee, both),
        StatusCodes.FORBIDDEN,
      ),
    ).toMatchObject({ code: "CANNOT_GRANT" });
    expect(
      await prisma.constructionLabourEmployee.findUniqueOrThrow({
        where: { id: employee.id },
      }),
    ).toMatchObject({ additionalRoleIds: [] });

    const own = await prisma.constructionLabourEmployee.findUniqueOrThrow({
      where: { id: clerk.employeeId },
    });
    expect(
      await refused(
        await updateEmployee(
          jsonRequest(`${BASE}/${own.id}/update`, clerk.cookie, {
            name: own.name,
            email: own.email,
            roleId: own.roleId,
            additionalRoleIds: [plain.id],
            joiningDate: "2026-01-01",
            wageType: "monthly",
            expectedUpdatedAt: own.updatedAt.toISOString(),
          }),
          params(own.id),
        ),
        StatusCodes.FORBIDDEN,
      ),
    ).toMatchObject({ code: "OWN_ROLE" });
  });

  it("leaves the sign-in on the Employee's Roles, when an edit that changes them is refused", async () => {
    const company = await ownerWithCompany();
    const labour = await seededRoleId(company.workspaceId);
    const keys = await roleUnder(company, "Key Holder", {
      "masters.labours": ["read"],
    });
    const leaves = await roleUnder(company, "Leave Desk", {
      "hrms.leaves": ["read"],
    });
    const employee = await created(company.cookie, {
      email: newEmail(),
      roleId: labour,
      additionalRoleIds: [keys.id],
      signIn: INVITED,
    });
    const userId = await joined(employee);
    // They work with another Company too, so only they may change the mobile.
    const other = await ownerWithCompany("Other Builders");
    await prisma.identityWorkspaceMember.create({
      data: {
        id: newId(),
        organizationId: other.workspaceId,
        userId,
        role: "member",
        createdAt: new Date(),
      },
    });

    // One Role taken and another given, in an edit the mobile refuses.
    expect(
      await refused(
        await update(company.cookie, employee, {
          additionalRoleIds: [leaves.id],
          mobile: "+919840012345",
        }),
        StatusCodes.CONFLICT,
      ),
    ).toMatchObject({ code: "MOBILE_LOCKED" });
    expect(
      await prisma.constructionLabourEmployee.findUniqueOrThrow({
        where: { id: employee.id },
      }),
    ).toMatchObject({ roleId: labour, additionalRoleIds: [keys.id] });
    const access = await accessOf(company, userId);
    expect(access.roleIds).toEqual([labour, keys.id]);
    expect(can(access, "masters.labours", "read")).toBe(true);
    expect(can(access, "hrms.leaves", "read")).toBe(false);
  });

  it("gets nothing from a deleted Role, neither access nor notifications", async () => {
    const company = await ownerWithCompany();
    const labour = await seededRoleId(company.workspaceId);
    const leaves = await roleUnder(company, "Leave Desk", {
      "hrms.leaves": ["read", "notification"],
    });
    const employee = await created(company.cookie, {
      email: newEmail(),
      roleId: labour,
      additionalRoleIds: [leaves.id],
      signIn: INVITED,
    });
    const userId = await joined(employee);
    const told = () =>
      notificationRecipients(prisma, {
        workspaceId: company.workspaceId,
        menu: "hrms.leaves",
        flag: "read",
        among: [userId],
      });
    expect(await told()).toEqual([userId]);

    await prisma.constructionOrganizationRole.update({
      where: { id: leaves.id },
      data: { deletedAt: new Date() },
    });
    expect(can(await accessOf(company, userId), "hrms.leaves", "read")).toBe(
      false,
    );
    expect(await told()).toEqual([]);
  });
});
