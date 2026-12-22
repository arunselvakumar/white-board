import { prisma } from "@repo/construction-db";
import { StatusCodes } from "http-status-codes";
import { describe, expect, it } from "vitest";

import { GET as listEmployees } from "@/app/api/construction/labour/employees/route";
import { GET as getMenuAccess } from "@/app/api/construction/organization/me/menu-access/route";
import { marketingTeam } from "@/src/composition/marketing-team";
import type { Flag } from "@/src/shared-kernel/access";
import { notificationRecipients } from "@/src/shared-kernel/access/notification-recipients";
import {
  jsonRequest,
  memberWith,
  ownerWithCompany,
  roleWith,
} from "@/test/companies";
import { TEST_ORIGIN } from "@/test/sessions";

import { GET as getRole } from "./[id]/route";
import { POST as updateRole } from "./[id]/update/route";
import { POST as createRole } from "./route";

const API = `${TEST_ORIGIN}/api/construction`;
const BASE = `${API}/organization/roles`;

type Grants = Partial<Record<string, readonly Flag[]>>;
type Role = {
  id: string;
  name: string;
  permissions: Grants;
  offDepartments: string[];
  updatedAt: string;
};

function params(id: string) {
  return { params: Promise.resolve({ id }) };
}

async function json<T>(response: Response): Promise<T> {
  return (await response.json()) as T;
}

async function read(cookie: string, id: string): Promise<Role> {
  const response = await getRole(
    jsonRequest(`${BASE}/${id}`, cookie),
    params(id),
  );
  expect(response.status).toBe(StatusCodes.OK);
  return json<Role>(response);
}

/** Saves the Role as it is now with some fields changed. */
async function save(
  cookie: string,
  id: string,
  changes: { permissions?: Grants; offDepartments?: string[] },
) {
  const role = await read(cookie, id);
  return updateRole(
    jsonRequest(`${BASE}/${id}/update`, cookie, {
      name: role.name,
      permissions: role.permissions,
      updatedAt: role.updatedAt,
      ...changes,
    }),
    params(id),
  );
}

async function roleIdOf(memberId: string): Promise<string> {
  const row = await prisma.constructionOrganizationTeamMember.findUniqueOrThrow(
    { where: { id: memberId } },
  );
  if (row.roleId == null) throw new Error("No Role");
  return row.roleId;
}

async function grantsOf(cookie: string): Promise<Grants> {
  const response = await getMenuAccess(
    jsonRequest(`${API}/organization/me/menu-access`, cookie),
  );
  expect(response.status).toBe(StatusCodes.OK);
  return (await json<{ grants: Grants }>(response)).grants;
}

const employees = (cookie: string) =>
  listEmployees(jsonRequest(`${API}/labour/employees`, cookie));

describe("A Role's departments HTTP (ADR CM-0072)", () => {
  it("hides and refuses all of a switched-off department, and gives it back with its ticks", async () => {
    const owner = await ownerWithCompany();
    const member = await memberWith(owner, {
      "masters.labours": ["read"],
      "hrms.attendance": ["read"],
      "labour.attendance": ["read"],
    });
    const roleId = await roleIdOf(member.memberId);
    expect((await read(owner.cookie, roleId)).offDepartments).toEqual([]);
    expect((await employees(member.cookie)).status).toBe(StatusCodes.OK);

    const off = await save(owner.cookie, roleId, {
      offDepartments: ["human_resources"],
    });
    expect(off.status).toBe(StatusCodes.OK);
    expect(await json(off)).toMatchObject({
      offDepartments: ["human_resources"],
      permissions: { "masters.labours": ["read"], "hrms.attendance": ["read"] },
    });
    expect(await grantsOf(member.cookie)).toEqual({
      "labour.attendance": ["read"],
    });
    expect((await employees(member.cookie)).status).toBe(StatusCodes.FORBIDDEN);

    // Saving without the list keeps the switch, as an older screen would.
    expect((await save(owner.cookie, roleId, {})).status).toBe(StatusCodes.OK);
    expect((await read(owner.cookie, roleId)).offDepartments).toEqual([
      "human_resources",
    ]);

    await save(owner.cookie, roleId, { offDepartments: [] });
    expect((await employees(member.cookie)).status).toBe(StatusCodes.OK);
    const audit = await prisma.constructionOrganizationAuditEvent.findFirst({
      where: { workspaceId: owner.workspaceId, action: "role.updated" },
      orderBy: { occurredAt: "asc" },
    });
    expect(audit?.after).toMatchObject({ offDepartments: ["human_resources"] });
  });

  it("opens a department for someone when any one of their Roles has it on, with that Role's ticks only", async () => {
    const owner = await ownerWithCompany();
    const member = await memberWith(owner, {
      "masters.labours": ["create", "read"],
      "marketing.visits": ["read"],
    });
    const mainId = await roleIdOf(member.memberId);
    await save(owner.cookie, mainId, { offDepartments: ["human_resources"] });
    const second = await roleWith(owner.workspaceId, owner.userId, {
      "masters.labours": ["read"],
    });
    await prisma.constructionOrganizationTeamMember.update({
      where: { id: member.memberId },
      data: { additionalRoleIds: [second] },
    });
    expect(await grantsOf(member.cookie)).toEqual({
      "masters.labours": ["read"],
      "marketing.visits": ["read"],
    });
  });

  it("sends no notifications from a switched-off department, and lists no Marketing Person", async () => {
    const owner = await ownerWithCompany();
    const member = await memberWith(owner, {
      "marketing.follow_ups": ["read", "notification"],
      "marketing.visits": ["create", "read"],
    });
    const reached = async () => ({
      notified: (
        await notificationRecipients(prisma, {
          workspaceId: owner.workspaceId,
          menu: "marketing.follow_ups",
          flag: "read",
        })
      ).includes(member.userId),
      marketing: (await marketingTeam.people(owner.workspaceId)).some(
        (person) => person.id === member.memberId,
      ),
    });
    expect(await reached()).toEqual({ notified: true, marketing: true });
    await save(owner.cookie, await roleIdOf(member.memberId), {
      offDepartments: ["marketing"],
    });
    expect(await reached()).toEqual({ notified: false, marketing: false });
  });

  it("lets a Member switch a department only when they hold what it gives or takes", async () => {
    const owner = await ownerWithCompany();
    const admin = await memberWith(owner, {
      "organization.roles": ["create", "read", "update"],
      "marketing.visits": ["read"],
    });
    const visits = await roleWith(owner.workspaceId, owner.userId, {
      "marketing.visits": ["read"],
    });
    const companies = await roleWith(owner.workspaceId, owner.userId, {
      "marketing.companies": ["read"],
    });
    expect(
      (await save(admin.cookie, visits, { offDepartments: ["marketing"] }))
        .status,
    ).toBe(StatusCodes.OK);
    const refused = await save(admin.cookie, companies, {
      offDepartments: ["marketing"],
    });
    expect(refused.status).toBe(StatusCodes.FORBIDDEN);
    expect(await json(refused)).toMatchObject({ code: "CANNOT_GRANT" });

    // Nor by switching on what someone else ticked.
    await save(owner.cookie, companies, { offDepartments: ["marketing"] });
    const opened = await save(admin.cookie, companies, { offDepartments: [] });
    expect(opened.status).toBe(StatusCodes.FORBIDDEN);
  });

  it("creates a Role with a department off, and refuses one it does not know", async () => {
    const owner = await ownerWithCompany();
    const add = (offDepartments: string[]) =>
      createRole(
        jsonRequest(BASE, owner.cookie, {
          name: "Field Executive",
          permissions: { "marketing.visits": ["read"] },
          offDepartments,
        }),
      );
    expect((await add(["purchase"])).status).toBe(StatusCodes.BAD_REQUEST);
    const created = await add(["marketing"]);
    expect(created.status).toBe(StatusCodes.CREATED);
    expect(await json(created)).toMatchObject({
      offDepartments: ["marketing"],
      permissions: { "marketing.visits": ["read"] },
    });
  });
});
