import { prisma } from "@repo/construction-db";
import { StatusCodes } from "http-status-codes";
import { describe, expect, it } from "vitest";

import { GET as getActivity } from "@/app/api/construction/labour/employees/[id]/activity/route";
import { GET as getCalendar } from "@/app/api/construction/labour/employees/[id]/attendance/route";
import { GET as getOpenApi } from "@/app/api/openapi.json/route";
import { prismaReportSource } from "@/src/reporting/infrastructure/prisma-report-source";
import { addDays, todayIn } from "@/src/shared-kernel/calendar-date";
import {
  addProject,
  jsonRequest,
  memberWith,
  ownerWithCompany,
} from "@/test/companies";
import { moveEmployee, seedEmployee } from "@/test/employees";
import { TEST_ORIGIN } from "@/test/sessions";

import { POST as setPaidLeave } from "../[id]/paid-leave/route";
import { POST as clearDays } from "./clear/route";
import { POST as markDays } from "./mark/route";
import { GET as getMonth } from "./month/route";
import { GET as exportRegister } from "./register/export/route";
import { GET as getRegister } from "./register/route";
import { GET as getSheet } from "./sheet/route";

const BASE = `${TEST_ORIGIN}/api/construction/labour/attendance/labour/company`;
const YESTERDAY = addDays(todayIn("Asia/Kolkata"), -1);
const WAGE = 70_000;

type Row = {
  employeeId: string;
  name: string;
  project: { id: string; name: string } | null;
  places: number;
  canMark: boolean;
  wagePerDay: number | null;
  attendance: {
    status: string;
    updatedAt: string;
    total: number | null;
  } | null;
};
type Sheet = {
  employees: Row[];
  totals: { marked: number; present: number; earned: number | null };
};

async function json<T>(response: Response): Promise<T> {
  return (await response.json()) as T;
}

function read(cookie: string, url: string): Request {
  return new Request(url, { headers: { cookie } });
}

async function sheet(cookie: string, date = YESTERDAY): Promise<Sheet> {
  const response = await getSheet(read(cookie, `${BASE}/sheet?date=${date}`));
  expect(response.status).toBe(StatusCodes.OK);
  return json<Sheet>(response);
}

function mark(cookie: string, groups: unknown, date = YESTERDAY) {
  return markDays(jsonRequest(`${BASE}/mark`, cookie, { date, groups }));
}

function clear(cookie: string, groups: unknown) {
  return clearDays(
    jsonRequest(`${BASE}/clear`, cookie, { date: YESTERDAY, groups }),
  );
}

async function owed(employeeId: string): Promise<number> {
  const sum = await prisma.constructionLabourLedgerEntry.aggregate({
    where: { partyType: "employee", partyId: employeeId },
    _sum: { amount: true },
  });
  return sum._sum.amount ?? 0;
}

async function fixtures() {
  const company = await ownerWithCompany();
  const { workspaceId, userId } = company;
  const [tower, villa] = await Promise.all([
    addProject(workspaceId, userId, "Tower A"),
    addProject(workspaceId, userId, "Villa"),
  ]);
  const add = (name: string, projectIds: string[], more = {}) =>
    seedEmployee({
      workspaceId,
      name,
      projectIds,
      wagePerDay: WAGE,
      weeklyHolidays: [],
      joiningDate: "2026-09-01",
      ...more,
    });
  return {
    company,
    tower,
    villa,
    arul: await add("Arul", []),
    bala: await add("Bala", [tower]),
    chitra: await add("Chitra", [tower, villa]),
    divya: await add("Divya", [villa]),
    inactive: await add("Inactive", [], { isActive: false }),
    later: await add("Later", [], { joiningDate: addDays(YESTERDAY, 1) }),
  };
}

const present = (employeeId: string) => ({ employeeId, status: "present" });

describe("company-wide Employee attendance HTTP (ADR CM-0057)", () => {
  it("shows every Employee who had joined, marks them in one save, and clears", async () => {
    const f = await fixtures();
    const { cookie, workspaceId } = f.company;
    const before = await sheet(cookie);
    expect(
      before.employees.map((row) => [
        row.name,
        row.project?.name ?? null,
        row.places,
      ]),
    ).toEqual([
      ["Arul", null, 1],
      ["Bala", "Tower A", 1],
      ["Chitra", "Tower A", 2],
      ["Chitra", "Villa", 2],
      ["Divya", "Villa", 1],
    ]);

    const response = await mark(cookie, [
      { projectId: null, marks: [present(f.arul)] },
      { projectId: f.tower, marks: [present(f.bala), present(f.chitra)] },
      {
        projectId: f.villa,
        marks: [{ employeeId: f.divya, status: "absent" }],
      },
    ]);
    expect(response.status).toBe(StatusCodes.OK);
    expect(await json(response)).toEqual({ saved: 4 });
    expect(await owed(f.arul)).toBe(WAGE);
    expect(await owed(f.divya)).toBe(0);

    const after = await sheet(cookie);
    expect(after.totals).toMatchObject({
      marked: 4,
      present: 3,
      earned: 3 * WAGE,
    });

    // The database keeps one live day under no Project.
    const day = await prisma.constructionLabourAttendance.findFirstOrThrow({
      where: { workspaceId, employeeId: f.arul, deletedAt: null },
    });
    expect(day.projectId).toBeNull();
    const again = await mark(cookie, [
      { projectId: null, marks: [present(f.arul)] },
    ]);
    expect(again.status).toBe(StatusCodes.CONFLICT);
    expect(await json(again)).toMatchObject({
      code: "ATTENDANCE_CHANGED",
      details: { employeeId: f.arul, projectId: null },
    });
    await expect(
      prisma.constructionLabourAttendance.create({
        data: { ...day, id: crypto.randomUUID() },
      }),
    ).rejects.toMatchObject({ code: "P2002" });

    const arul = after.employees.find((row) => row.employeeId === f.arul);
    const cleared = await clear(cookie, [
      {
        projectId: null,
        employeeIds: [f.arul],
        expected: { [f.arul]: arul?.attendance?.updatedAt },
      },
    ]);
    expect(cleared.status).toBe(StatusCodes.NO_CONTENT);
    expect(await owed(f.arul)).toBe(0);
  });

  it("refuses a row in the wrong place and saves none of them", async () => {
    const f = await fixtures();
    const { cookie } = f.company;
    for (const [employeeId, projectId, code] of [
      [f.bala, null, "EMPLOYEE_NOT_WITHOUT_PROJECT"],
      [f.later, null, "EMPLOYEE_NOT_WITHOUT_PROJECT"],
      [f.inactive, null, "EMPLOYEE_INACTIVE"],
      [f.bala, f.villa, "EMPLOYEE_NOT_ON_PROJECT"],
    ] as const) {
      const response = await mark(cookie, [
        { projectId: f.tower, marks: [present(f.chitra)] },
        { projectId, marks: [present(employeeId)] },
      ]);
      expect(response.status).toBe(StatusCodes.BAD_REQUEST);
      expect(await json(response)).toMatchObject({
        code,
        details: { employeeId, projectId },
      });
    }
    expect(await owed(f.chitra)).toBe(0);
  });

  it("follows transfers: the sheet shows where each Employee was that day", async () => {
    const f = await fixtures();
    await moveEmployee({
      workspaceId: f.company.workspaceId,
      employeeId: f.bala,
      fromProjectId: f.tower,
      toProjectId: null,
      date: YESTERDAY,
    });
    const placeOf = async (date: string) =>
      (await sheet(f.company.cookie, date)).employees
        .filter((row) => row.employeeId === f.bala)
        .map((row) => row.project?.name ?? null);
    expect(await placeOf(addDays(YESTERDAY, -1))).toEqual(["Tower A"]);
    expect(await placeOf(YESTERDAY)).toEqual([null]);
  });

  it("covers only the Projects a member may open, and no Project with Employees Read", async () => {
    const f = await fixtures();
    const onTower = async (permissions: Parameters<typeof memberWith>[1]) => {
      const joined = await memberWith(f.company, permissions);
      await prisma.constructionOrganizationTeamMemberProject.create({
        data: { memberId: joined.memberId, projectId: f.tower },
      });
      return joined.cookie;
    };
    const names = async (cookie: string) =>
      (await sheet(cookie)).employees.map((row) => [
        row.name,
        row.project?.name ?? null,
      ]);

    const supervisor = await onTower({
      "labour.attendance": ["read", "create"],
      "hrms.attendance": ["read"],
    });
    // Divya is only on Villa: hidden, not shown as on no Project.
    expect(await names(supervisor)).toEqual([
      ["Bala", "Tower A"],
      ["Chitra", "Tower A"],
    ]);
    const { employees } = await sheet(supervisor);
    expect(employees[0]?.wagePerDay).toBeNull();
    for (const projectId of [f.villa, null])
      expect(
        (
          await mark(supervisor, [
            {
              projectId,
              marks: [present(projectId == null ? f.arul : f.divya)],
            },
          ])
        ).status,
      ).toBe(StatusCodes.FORBIDDEN);

    const hr = await onTower({
      "labour.attendance": ["read", "create"],
      "hrms.attendance": ["read"],
      "masters.labours": ["read"],
    });
    // The members' own Employees ("Member", on no Project) are listed too.
    expect((await names(hr)).filter(([name]) => name !== "Member")).toEqual([
      ["Arul", null],
      ["Bala", "Tower A"],
      ["Chitra", "Tower A"],
    ]);
    expect(
      (await mark(hr, [{ projectId: null, marks: [present(f.arul)] }])).status,
    ).toBe(StatusCodes.OK);
    // Changing and clearing need their own flags.
    const saved = (await sheet(hr)).employees[0]?.attendance?.updatedAt;
    const change = { [f.arul]: saved };
    expect(
      (
        await mark(hr, [
          { projectId: null, marks: [present(f.arul)], expected: change },
        ])
      ).status,
    ).toBe(StatusCodes.FORBIDDEN);
    expect(
      (
        await clear(hr, [
          { projectId: null, employeeIds: [f.arul], expected: change },
        ])
      ).status,
    ).toBe(StatusCodes.FORBIDDEN);

    const outsider = await onTower({ "masters.labours": ["read"] });
    expect(
      (await getSheet(read(outsider, `${BASE}/sheet?date=${YESTERDAY}`)))
        .status,
    ).toBe(StatusCodes.FORBIDDEN);
  });

  it("needs HRMS Attendance Read as well, whatever else the Role holds (ADR CM-0071)", async () => {
    const f = await fixtures();
    const refused = async (permissions: Parameters<typeof memberWith>[1]) => {
      const { cookie } = await memberWith(f.company, permissions);
      const days = `from=${YESTERDAY}&to=${YESTERDAY}`;
      const responses = await Promise.all([
        getSheet(read(cookie, `${BASE}/sheet?date=${YESTERDAY}`)),
        getMonth(read(cookie, `${BASE}/month?month=${YESTERDAY.slice(0, 7)}`)),
        getRegister(read(cookie, `${BASE}/register?${days}`)),
        exportRegister(read(cookie, `${BASE}/register/export?${days}`)),
        mark(cookie, [{ projectId: null, marks: [present(f.arul)] }]),
        clear(cookie, [
          {
            projectId: null,
            employeeIds: [f.arul],
            expected: { [f.arul]: new Date().toISOString() },
          },
        ]),
      ]);
      return responses.map((response) => response.status);
    };
    const all = Array.from({ length: 6 }, () => StatusCodes.FORBIDDEN);
    expect(
      await refused({
        "labour.attendance": ["read", "create", "update", "delete", "export"],
        "masters.labours": ["read"],
      }),
    ).toEqual(all);
    // Nor does HRMS Attendance open it alone.
    expect(
      await refused({
        "hrms.attendance": ["read", "create", "update", "delete", "export"],
      }),
    ).toEqual(all);
  });

  it("needs it to change the paid leave of a day under no Project too, but not of a Project's", async () => {
    const f = await fixtures();
    const { cookie: ownerCookie, workspaceId } = f.company;
    const onLeave = (employeeId: string) => ({
      employeeId,
      status: "on_leave",
    });
    const marked = await mark(ownerCookie, [
      { projectId: null, marks: [onLeave(f.arul)] },
      { projectId: f.tower, marks: [onLeave(f.bala)] },
    ]);
    expect(marked.status).toBe(StatusCodes.OK);
    const pay = async (cookie: string, employeeId: string) => {
      const day = await prisma.constructionLabourAttendance.findFirstOrThrow({
        where: { workspaceId, employeeId },
      });
      const response = await setPaidLeave(
        jsonRequest(
          `${TEST_ORIGIN}/api/construction/labour/attendance/labour/${day.id}/paid-leave`,
          cookie,
          {
            isPaidLeave: true,
            expectedUpdatedAt: day.updatedAt.toISOString(),
          },
        ),
        { params: Promise.resolve({ id: day.id }) },
      );
      return response.status;
    };
    const editor = async (more: Parameters<typeof memberWith>[1]) => {
      const joined = await memberWith(f.company, {
        "labour.attendance": ["read", "update"],
        "masters.labours": ["read"],
        ...more,
      });
      await prisma.constructionOrganizationTeamMemberProject.create({
        data: { memberId: joined.memberId, projectId: f.tower },
      });
      return joined.cookie;
    };
    const without = await editor({});
    expect(await pay(without, f.arul)).toBe(StatusCodes.FORBIDDEN);
    expect(await owed(f.arul)).toBe(0);
    expect(await pay(without, f.bala)).toBe(StatusCodes.OK);
    expect(
      await pay(await editor({ "hrms.attendance": ["read"] }), f.arul),
    ).toBe(StatusCodes.OK);
    expect(await owed(f.arul)).toBe(WAGE);
  });

  it("shows a day under no Project in the month, on the Employee's page and in the report", async () => {
    const f = await fixtures();
    const { cookie, workspaceId } = f.company;
    await mark(cookie, [
      { projectId: null, marks: [present(f.arul)] },
      { projectId: f.tower, marks: [present(f.bala)] },
    ]);

    const month = await json<{
      projectId: string | null;
      employees: { name: string; days: { date: string; code: string }[] }[];
      totals: { present: number; total: number };
    }>(
      await getMonth(
        read(cookie, `${BASE}/month?month=${YESTERDAY.slice(0, 7)}`),
      ),
    );
    expect(month.projectId).toBeNull();
    expect(
      month.employees.find((row) => row.name === "Arul")?.days,
    ).toMatchObject([{ date: YESTERDAY, code: "P" }]);
    expect(month.totals).toMatchObject({ present: 2, total: 2 * WAGE });

    const context = { params: Promise.resolve({ id: f.arul }) };
    const own = `${TEST_ORIGIN}/api/construction/labour/employees/${f.arul}`;
    // A member who may open Employees sees the day, though it has no Project.
    const viewer = await memberWith(f.company, { "masters.labours": ["read"] });
    const calendar = await json<{
      months: { days: { places: { place: { name: string } }[] }[] }[];
    }>(
      await getCalendar(
        read(viewer.cookie, `${own}/attendance?to=${YESTERDAY.slice(0, 7)}`),
        context,
      ),
    );
    expect(
      calendar.months.flatMap((item) =>
        item.days.flatMap((day) => day.places.map((at) => at.place.name)),
      ),
    ).toEqual(["No Project"]);
    const activity = await json<{
      items: { kind: string; project?: unknown }[];
    }>(
      await getActivity(
        read(viewer.cookie, `${own}/activity?type=attendance`),
        context,
      ),
    );
    expect(activity.items).toMatchObject([
      { kind: "attendance", project: null },
    ]);

    const range = { from: YESTERDAY, to: YESTERDAY };
    const source = prismaReportSource(prisma);
    const every = await source.projectLabourDays(workspaceId, null, range);
    expect(every.days.map((day) => day.projectId).sort()).toEqual(
      [f.tower, null].sort(),
    );
    const some = await source.projectLabourDays(workspaceId, [f.tower], range);
    expect(some.days.map((day) => day.projectId)).toEqual([f.tower]);
  });

  it("lists the routes on /api/docs", async () => {
    const document = await json<{ paths: Record<string, unknown> }>(
      getOpenApi(),
    );
    for (const path of ["sheet", "mark", "clear", "month"])
      expect(document.paths).toHaveProperty([
        `/api/construction/labour/attendance/labour/company/${path}`,
      ]);
  });
});
