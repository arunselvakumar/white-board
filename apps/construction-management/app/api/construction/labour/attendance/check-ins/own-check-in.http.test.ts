import { prisma } from "@repo/construction-db";
import { describe, expect, it } from "vitest";

import { createCheckInHandlers } from "@/src/labour/infrastructure/check-in-factory";
import type { Flag } from "@/src/shared-kernel/access";
import { addDays, todayIn } from "@/src/shared-kernel/calendar-date";
import {
  addProject,
  givePlan,
  jsonRequest,
  memberWith,
  ownerWithCompany,
} from "@/test/companies";
import { moveEmployee, seedEmployee } from "@/test/employees";
import { pngBytes } from "@/test/files";
import { TEST_ORIGIN } from "@/test/sessions";

import { GET as getEntryPhoto } from "./[id]/photo/route";
import { POST as voidCheckIn } from "./[id]/void/route";
import type {
  GetConstructionLabourCheckInPersonResponseModel as PersonPage,
  GetConstructionLabourOwnCheckInResponseModel as Own,
  RecordConstructionLabourCheckInResponseModel as Recorded,
} from "./check-in-models";
import { GET as getOwn } from "./me/route";
import { GET as getPerson } from "./person/route";
import { POST as recordCheckIn } from "./route";

const BASE = `${TEST_ORIGIN}/api/construction/labour/attendance/check-ins`;
const PHOTO = Buffer.from(pngBytes(2048)).toString("base64");
const TODAY = todayIn("Asia/Kolkata");

type Company = Awaited<ReturnType<typeof ownerWithCompany>>;

async function json<T>(response: Response): Promise<T> {
  return (await response.json()) as T;
}

/** A member who signs in, their Employee, and the Projects they are put on. */
async function employeeWith(
  company: Company,
  projects: readonly string[] = [],
  permissions: Record<string, Flag[]> = {},
) {
  const member = await memberWith(company, permissions);
  const { id: employeeId } =
    await prisma.constructionLabourEmployee.findFirstOrThrow({
      where: { teamMemberId: member.memberId },
      select: { id: true },
    });
  const ids: string[] = [];
  for (const name of projects) {
    const projectId = await addProject(
      company.workspaceId,
      company.userId,
      name,
    );
    await moveEmployee({
      workspaceId: company.workspaceId,
      employeeId,
      fromProjectId: null,
      toProjectId: projectId,
      date: "2026-02-01",
    });
    ids.push(projectId);
  }
  return { ...member, employeeId, projectIds: ids };
}

async function own(cookie: string): Promise<Own["checkIn"]> {
  const response = await getOwn(jsonRequest(`${BASE}/me`, cookie));
  expect(response.status).toBe(200);
  return (await json<Own>(response)).checkIn;
}

function record(
  cookie: string,
  personId: string,
  projectId: string | null,
  action: "check_in" | "check_out" = "check_in",
) {
  return recordCheckIn(
    jsonRequest(BASE, cookie, {
      projectId,
      kind: "employee",
      personId,
      action,
      photo: PHOTO,
    }),
  );
}

async function refusal(response: Response) {
  const { code } = await json<{ code: string }>(response);
  return { status: response.status, code };
}

describe("an Employee's own check-in (ADR CM-0076)", () => {
  it("checks in and out with no permission at all, and marks the day", async () => {
    const company = await ownerWithCompany();
    const me = await employeeWith(company, ["Mobis"]);
    const [mobis = ""] = me.projectIds;

    expect(await own(me.cookie)).toEqual({
      employeeId: me.employeeId,
      timeZone: "Asia/Kolkata",
      state: { status: "none", since: null },
      checkedInAt: null,
      places: [{ projectId: mobis, projectName: "Mobis" }],
    });

    const page = await getPerson(
      jsonRequest(
        `${BASE}/person?projectId=${mobis}&kind=employee&personId=${me.employeeId}`,
        me.cookie,
      ),
    );
    expect(page.status).toBe(200);
    expect(await json<PersonPage>(page)).toMatchObject({
      canCheckIn: true,
      canVoid: false,
      canVoidEmployee: false,
    });

    const checkedIn = await record(me.cookie, me.employeeId, mobis);
    expect(checkedIn.status).toBe(201);
    const { entry, day } = await json<Recorded>(checkedIn);
    expect(day).toMatchObject({ effect: "created", status: "present" });
    expect(await own(me.cookie)).toMatchObject({
      state: { status: "in", since: entry.at },
      checkedInAt: { projectId: mobis, projectName: "Mobis" },
    });

    const photo = await getEntryPhoto(
      jsonRequest(`${BASE}/${entry.id}/photo`, me.cookie),
      { params: Promise.resolve({ id: entry.id }) },
    );
    expect(photo.status).toBe(200);

    const checkedOut = await record(
      me.cookie,
      me.employeeId,
      mobis,
      "check_out",
    );
    expect(checkedOut.status).toBe(201);
    expect(await own(me.cookie)).toMatchObject({
      state: { status: "out" },
      checkedInAt: null,
      places: [{ projectId: mobis }],
    });
  });

  it("sees a check-in somebody else recorded for them", async () => {
    const company = await ownerWithCompany();
    const me = await employeeWith(company, ["Mobis"]);
    const [mobis = ""] = me.projectIds;
    expect((await record(company.cookie, me.employeeId, mobis)).status).toBe(
      201,
    );
    expect(await own(me.cookie)).toMatchObject({
      state: { status: "in" },
      checkedInAt: { projectName: "Mobis" },
    });
  });

  it("allows only themselves, and never a void", async () => {
    const company = await ownerWithCompany();
    const me = await employeeWith(company, ["Mobis"]);
    const [mobis = ""] = me.projectIds;
    const other = await seedEmployee({
      workspaceId: company.workspaceId,
      projectIds: [mobis],
    });
    const denied = { status: 403, code: "PERMISSION_DENIED" };

    expect(await refusal(await record(me.cookie, other, mobis))).toEqual(
      denied,
    );
    expect(
      await refusal(
        await getPerson(
          jsonRequest(
            `${BASE}/person?projectId=${mobis}&kind=employee&personId=${other}`,
            me.cookie,
          ),
        ),
      ),
    ).toEqual(denied);
    const theirs = await json<Recorded>(
      await record(company.cookie, other, mobis),
    );
    expect(
      await refusal(
        await getEntryPhoto(
          jsonRequest(`${BASE}/${theirs.entry.id}/photo`, me.cookie),
          { params: Promise.resolve({ id: theirs.entry.id }) },
        ),
      ),
    ).toEqual(denied);

    const mine = await json<Recorded>(
      await record(me.cookie, me.employeeId, mobis),
    );
    expect(
      await refusal(
        await voidCheckIn(
          jsonRequest(`${BASE}/${mine.entry.id}/void`, me.cookie, {
            reason: "Wrong",
          }),
          { params: Promise.resolve({ id: mine.entry.id }) },
        ),
      ),
    ).toEqual(denied);
  });

  it("records only at a Project they are on", async () => {
    const company = await ownerWithCompany();
    const me = await employeeWith(company, ["Mobis"]);
    const villa = await addProject(
      company.workspaceId,
      company.userId,
      "Villa",
    );
    expect(
      await refusal(await record(me.cookie, me.employeeId, villa)),
    ).toEqual({ status: 400, code: "EMPLOYEE_NOT_ON_PROJECT" });
  });

  it("offers every Project by name, and is at one of them at a time", async () => {
    const company = await ownerWithCompany();
    const me = await employeeWith(company, ["Villa", "Mobis"]);
    const [villa = "", mobis = ""] = me.projectIds;
    expect((await own(me.cookie))?.places).toEqual([
      { projectId: mobis, projectName: "Mobis" },
      { projectId: villa, projectName: "Villa" },
    ]);

    expect((await record(me.cookie, me.employeeId, mobis)).status).toBe(201);
    expect(
      await refusal(await record(me.cookie, me.employeeId, villa)),
    ).toEqual({ status: 409, code: "ALREADY_CHECKED_IN" });
    expect(
      (await record(me.cookie, me.employeeId, mobis, "check_out")).status,
    ).toBe(201);
    expect((await record(me.cookie, me.employeeId, villa)).status).toBe(201);
    expect(await own(me.cookie)).toMatchObject({
      checkedInAt: { projectId: villa },
    });
  });

  it("works on no Project, for the Owner too", async () => {
    const company = await ownerWithCompany();
    const me = await employeeWith(company);
    const none = [{ projectId: null, projectName: null }];
    expect(await own(me.cookie)).toMatchObject({ places: none });
    expect((await record(me.cookie, me.employeeId, null)).status).toBe(201);
    expect(await own(me.cookie)).toMatchObject({
      state: { status: "in" },
      checkedInAt: none[0],
    });
    expect(await own(company.cookie)).toMatchObject({
      state: { status: "none" },
      places: none,
    });
  });

  it("forgets a Check In left open for 16 hours, and one they were taken off", async () => {
    const company = await ownerWithCompany();
    const me = await employeeWith(company, ["Mobis"]);
    const [mobis = ""] = me.projectIds;
    expect((await record(me.cookie, me.employeeId, mobis)).status).toBe(201);

    const later = createCheckInHandlers({
      clock: () => new Date(Date.now() + 16 * 3_600_000),
    });
    expect(
      (await later.own(company.workspaceId, me.employeeId))?.state.status,
    ).toBe("none");

    const villa = await addProject(
      company.workspaceId,
      company.userId,
      "Villa",
    );
    await moveEmployee({
      workspaceId: company.workspaceId,
      employeeId: me.employeeId,
      fromProjectId: mobis,
      toProjectId: villa,
      date: TODAY,
    });
    expect(await own(me.cookie)).toMatchObject({
      state: { status: "none" },
      checkedInAt: null,
      places: [{ projectId: villa }],
    });
  });

  it("has nothing for an inactive or not yet joined Employee, or on an ended plan", async () => {
    const company = await ownerWithCompany();
    const me = await employeeWith(company, ["Mobis"]);
    const update = (data: { isActive?: boolean; joiningDate?: Date }) =>
      prisma.constructionLabourEmployee.update({
        where: { id: me.employeeId },
        data,
      });
    await update({ isActive: false });
    expect(await own(me.cookie)).toBeNull();
    await update({ isActive: true });

    const fresh = await employeeWith(company);
    await prisma.constructionLabourEmployee.update({
      where: { id: fresh.employeeId },
      data: { joiningDate: new Date(`${addDays(TODAY, 3)}T00:00:00Z`) },
    });
    expect(await own(fresh.cookie)).toBeNull();

    await givePlan(company.workspaceId, {
      endsAt: new Date(Date.now() - 60_000),
    });
    expect(await own(me.cookie)).toBeNull();
    const [mobis = ""] = me.projectIds;
    expect(
      await refusal(await record(me.cookie, me.employeeId, mobis)),
    ).toEqual({ status: 402, code: "PLAN_EXPIRED" });
  });

  it("needs a Session", async () => {
    const response = await getOwn(new Request(`${BASE}/me`));
    expect(response.status).toBe(401);
  });
});
