import { prisma } from "@repo/construction-db";
import ExcelJS from "exceljs";
import { StatusCodes } from "http-status-codes";
import { describe, expect, it } from "vitest";

import { GET as getEntryPhoto } from "@/app/api/construction/labour/attendance/check-ins/[id]/photo/route";
import { POST as voidCheckIn } from "@/app/api/construction/labour/attendance/check-ins/[id]/void/route";
import type {
  GetConstructionLabourCheckInEmployeeDayResponseModel as EmployeeDay,
  RecordConstructionLabourCheckInResponseModel as Recorded,
} from "@/app/api/construction/labour/attendance/check-ins/check-in-models";
import { GET as getEmployeeDay } from "@/app/api/construction/labour/attendance/check-ins/employee-day/route";
import { GET as getRecordPhoto } from "@/app/api/construction/labour/attendance/check-ins/people/[kind]/[personId]/photo/route";
import { GET as getPerson } from "@/app/api/construction/labour/attendance/check-ins/person/route";
import { POST as recordCheckIn } from "@/app/api/construction/labour/attendance/check-ins/route";
import { GET as getActivity } from "@/app/api/construction/labour/employees/[id]/activity/route";
import { GET as getOpenApi } from "@/app/api/openapi.json/route";
import { createCheckInHandlers } from "@/src/labour/infrastructure/check-in-factory";
import type { Flag } from "@/src/shared-kernel/access";
import { addDays, todayIn } from "@/src/shared-kernel/calendar-date";
import { newId } from "@/src/shared-kernel/ids";
import {
  addProject,
  jsonRequest,
  memberWith,
  ownerWithCompany,
} from "@/test/companies";
import { moveEmployee, seedEmployee } from "@/test/employees";
import { pngBytes } from "@/test/files";
import { TEST_ORIGIN } from "@/test/sessions";

import { POST as markDays } from "../mark/route";
import { GET as exportRegister } from "./export/route";
import type { ListConstructionLabourAttendanceRegisterResponseModel as Register } from "./register-models";
import { GET as getRegister } from "./route";

const ATTENDANCE = `${TEST_ORIGIN}/api/construction/labour/attendance`;
const COMPANY = `${ATTENDANCE}/labour/company`;
const CHECK_INS = `${ATTENDANCE}/check-ins`;
const TODAY = todayIn("Asia/Kolkata");
const YESTERDAY = addDays(TODAY, -1);
const WAGE = 70_000;
const PHOTO = Buffer.from(pngBytes(2048)).toString("base64");
/** Nagercoil; the office's centre. */
const OFFICE = { latitude: 8.178, longitude: 77.428 };

async function json<T>(response: Response): Promise<T> {
  return (await response.json()) as T;
}

function read(cookie: string, url: string): Request {
  return new Request(url, { headers: { cookie } });
}

async function fixtures() {
  const company = await ownerWithCompany();
  const { workspaceId, userId } = company;
  const tower = await addProject(workspaceId, userId, "Tower A");
  const add = (name: string, projectIds: string[], more = {}) =>
    seedEmployee({
      workspaceId,
      name,
      projectIds,
      wagePerDay: WAGE,
      weeklyHolidays: [],
      joiningDate: "2026-01-01",
      ...more,
    });
  const office = await prisma.constructionOrganizationDepartment.create({
    data: {
      id: newId(),
      workspaceId,
      name: "Planning",
      createdBy: "test",
      updatedBy: "test",
    },
  });
  const architect = await prisma.constructionOrganizationRole.create({
    data: {
      id: newId(),
      workspaceId,
      name: "Architect",
      departmentId: office.id,
      createdBy: "test",
      updatedBy: "test",
    },
  });
  await prisma.constructionHrmsBranch.create({
    data: {
      id: newId(),
      workspaceId,
      kind: "office_branch",
      name: "Head Office",
      latitude: OFFICE.latitude,
      longitude: OFFICE.longitude,
      radiusMetres: 100,
      createdBy: "test",
      updatedBy: "test",
    },
  });
  return {
    company,
    tower,
    planning: office.id,
    arul: await add("Arul", []),
    bala: await add("Bala", [tower], { employeeCode: "E-2" }),
    nimiha: await add("Nimiha", [], { roleId: architect.id }),
  };
}

type Fixtures = Awaited<ReturnType<typeof fixtures>>;

function checkIn(
  cookie: string,
  personId: string,
  more: Record<string, unknown> = {},
) {
  return recordCheckIn(
    jsonRequest(CHECK_INS, cookie, {
      projectId: null,
      kind: "employee",
      personId,
      action: "check_in",
      photo: PHOTO,
      location: { ...OFFICE, accuracyMetres: 10 },
      ...more,
    }),
  );
}

/** Both ends of a day under no Project, on a clock of the test's choosing. */
async function workedDay(f: Fixtures, employeeId: string, date: string) {
  for (const [action, time] of [
    ["check_in", "08:24"],
    ["check_out", "18:57"],
  ] as const)
    await createCheckInHandlers({
      clock: () => new Date(`${date}T${time}:00+05:30`),
    }).record({
      workspaceId: f.company.workspaceId,
      userId: f.company.userId,
      projectId: null,
      kind: "employee",
      personId: employeeId,
      action,
      photo: PHOTO,
      location: { ...OFFICE, accuracyMetres: 10 },
    });
}

async function register(
  cookie: string,
  params: Record<string, string>,
): Promise<Register> {
  const response = await getRegister(
    read(cookie, `${COMPANY}/register?${String(new URLSearchParams(params))}`),
  );
  expect(response.status).toBe(StatusCodes.OK);
  return json<Register>(response);
}

async function employeeDay(cookie: string, employeeId: string, date: string) {
  const response = await getEmployeeDay(
    read(
      cookie,
      `${CHECK_INS}/employee-day?employeeId=${employeeId}&date=${date}`,
    ),
  );
  expect(response.status).toBe(StatusCodes.OK);
  return json<EmployeeDay>(response);
}

async function owed(employeeId: string): Promise<number> {
  const sum = await prisma.constructionLabourLedgerEntry.aggregate({
    where: { partyType: "employee", partyId: employeeId },
    _sum: { amount: true },
  });
  return sum._sum.amount ?? 0;
}

async function memberOnTower(f: Fixtures, permissions: Record<string, Flag[]>) {
  const joined = await memberWith(f.company, permissions);
  await prisma.constructionOrganizationTeamMemberProject.create({
    data: { memberId: joined.memberId, projectId: f.tower },
  });
  return joined.cookie;
}

const yesterday = { from: YESTERDAY, to: YESTERDAY };

describe("Check-In under no Project (ADR CM-0058)", () => {
  it("marks an Employee on no Project Present with a photo, and a void clears the day", async () => {
    const f = await fixtures();
    const { cookie } = f.company;
    expect(await employeeDay(cookie, f.arul, TODAY)).toMatchObject({
      next: "check_in",
      entries: [],
      siteFence: null,
    });

    const response = await checkIn(cookie, f.arul);
    expect(response.status).toBe(StatusCodes.CREATED);
    const { entry, day } = await json<Recorded>(response);
    expect(entry).toMatchObject({ projectId: null, hasPhoto: true });
    expect(day).toMatchObject({ effect: "created", status: "present" });
    expect(await owed(f.arul)).toBe(WAGE);
    const stored = await prisma.constructionLabourAttendance.findFirstOrThrow({
      where: { employeeId: f.arul, deletedAt: null },
    });
    expect(stored.projectId).toBeNull();

    const open = await employeeDay(cookie, f.arul, TODAY);
    expect(open.next).toBe("check_out");
    expect(open.entries).toMatchObject([{ id: entry.id }]);

    const context = { params: Promise.resolve({ id: entry.id }) };
    const photo = await getEntryPhoto(
      read(cookie, `${CHECK_INS}/${entry.id}/photo`),
      context,
    );
    expect(photo.status).toBe(StatusCodes.OK);

    const activity = await json<{ items: unknown[] }>(
      await getActivity(
        read(
          cookie,
          `${TEST_ORIGIN}/api/construction/labour/employees/${f.arul}/activity?type=check_ins`,
        ),
        { params: Promise.resolve({ id: f.arul }) },
      ),
    );
    expect(activity.items).toMatchObject([{ kind: "check_in", project: null }]);

    const voided = await voidCheckIn(
      jsonRequest(`${CHECK_INS}/${entry.id}/void`, cookie, {
        reason: "Wrong person",
      }),
      context,
    );
    expect(await json(voided)).toMatchObject({ day: { effect: "cleared" } });
    expect(await owed(f.arul)).toBe(0);
  });

  it("refuses someone on a Project, a Vendor, and a member who may not see every Employee", async () => {
    const f = await fixtures();
    const { cookie } = f.company;
    const onProject = await checkIn(cookie, f.bala);
    expect(onProject.status).toBe(StatusCodes.BAD_REQUEST);
    expect(await json(onProject)).toMatchObject({
      code: "EMPLOYEE_NOT_WITHOUT_PROJECT",
    });
    expect((await employeeDay(cookie, f.bala, TODAY)).next).toBeNull();
    expect(
      await json(await checkIn(cookie, f.bala, { kind: "vendor" })),
    ).toMatchObject({ code: "PROJECT_REQUIRED" });
    // Leaving the Project out by mistake is not the same as none.
    expect(
      (await checkIn(cookie, f.arul, { projectId: undefined })).status,
    ).toBe(StatusCodes.BAD_REQUEST);

    const supervisor = await memberOnTower(f, {
      "labour.attendance": ["read", "create"],
    });
    expect((await checkIn(supervisor, f.arul)).status).toBe(
      StatusCodes.FORBIDDEN,
    );
    for (const get of [
      () =>
        getPerson(
          read(
            supervisor,
            `${CHECK_INS}/person?kind=employee&personId=${f.arul}`,
          ),
        ),
      () =>
        getEmployeeDay(
          read(
            supervisor,
            `${CHECK_INS}/employee-day?employeeId=${f.arul}&date=${TODAY}`,
          ),
        ),
      () =>
        getRecordPhoto(
          read(supervisor, `${CHECK_INS}/people/employee/${f.arul}/photo`),
          { params: Promise.resolve({ kind: "employee", personId: f.arul }) },
        ),
    ])
      expect((await get()).status).toBe(StatusCodes.FORBIDDEN);

    const hr = await memberOnTower(f, {
      "labour.attendance": ["read", "create"],
      "masters.labours": ["read"],
    });
    expect((await checkIn(hr, f.arul)).status).toBe(StatusCodes.CREATED);
  });

  it("still checks out an Employee put on a Project after they checked in", async () => {
    const f = await fixtures();
    const { cookie, workspaceId } = f.company;
    await prisma.constructionLabourEmployee.update({
      where: { id: f.arul },
      data: { joiningDate: new Date(`${TODAY}T00:00:00Z`) },
    });
    expect((await checkIn(cookie, f.arul)).status).toBe(StatusCodes.CREATED);
    await moveEmployee({
      workspaceId,
      employeeId: f.arul,
      fromProjectId: null,
      toProjectId: f.tower,
      date: TODAY,
    });
    expect((await employeeDay(cookie, f.arul, TODAY)).next).toBe("check_out");
    expect(
      (await checkIn(cookie, f.arul, { action: "check_out" })).status,
    ).toBe(StatusCodes.CREATED);
  });
});

describe("the attendance list (ADR CM-0058)", () => {
  it("lists every Employee of a date with their Department, times and where they were recorded", async () => {
    const f = await fixtures();
    const { cookie } = f.company;
    await workedDay(f, f.nimiha, YESTERDAY);

    const list = await register(cookie, yesterday);
    expect(list.total).toBe(3);
    expect(list.nextCursor).toBeNull();
    expect(list.canExport).toBe(true);
    expect(list.departments.map((item) => item.name)).toContain("Planning");
    expect(list.items.map((row) => [row.name, row.status])).toEqual([
      ["Arul", null],
      ["Bala", null],
      ["Nimiha", "present"],
    ]);
    expect(list.items[2]).toMatchObject({
      role: { name: "Architect" },
      department: { id: f.planning, name: "Planning" },
      project: null,
      checkIn: "08:24",
      checkOut: "18:57",
      minutes: 633,
      recorded: {
        checkIn: { hasPhoto: true, place: "Head Office", fence: null },
        checkOut: { hasPhoto: true, place: "Head Office" },
      },
    });
    expect(list.items[1]).toMatchObject({
      project: { id: f.tower, name: "Tower A" },
      recorded: { checkIn: null, checkOut: null },
    });

    const names = async (more: Record<string, string>) =>
      (await register(cookie, { ...yesterday, ...more })).items.map(
        (row) => row.name,
      );
    expect(await names({ departmentId: f.planning })).toEqual(["Nimiha"]);
    expect(await names({ status: "present" })).toEqual(["Nimiha"]);
    expect(await names({ status: "not_marked" })).toEqual(["Arul", "Bala"]);
    expect(await names({ projectId: f.tower })).toEqual(["Bala"]);
    expect(await names({ projectId: "none" })).toEqual(["Arul", "Nimiha"]);
    expect(await names({ q: "e-2" })).toEqual(["Bala"]);
  });

  it("pages the marked days of a range, newest first and by name, with the same filters", async () => {
    const f = await fixtures();
    const { cookie } = f.company;
    const before = addDays(YESTERDAY, -1);
    for (const date of [before, YESTERDAY]) {
      const response = await markDays(
        jsonRequest(`${COMPANY}/mark`, cookie, {
          date,
          groups: [
            {
              // Nimiha first, so the order cannot come from the ids.
              projectId: null,
              marks: [
                { employeeId: f.nimiha, status: "absent" },
                { employeeId: f.arul, status: "present" },
              ],
            },
            {
              projectId: f.tower,
              marks: [{ employeeId: f.bala, status: "present" }],
            },
          ],
        }),
      );
      expect(response.status).toBe(StatusCodes.OK);
    }

    const range = { from: addDays(TODAY, -6), to: TODAY };
    const seen: [string, string][] = [];
    let after: string | null = null;
    let pages = 0;
    do {
      const page: Register = await register(cookie, {
        ...range,
        limit: "4",
        ...(after == null ? {} : { after }),
      });
      expect(page.total).toBe(6);
      seen.push(
        ...page.items.map((row): [string, string] => [row.date, row.name]),
      );
      after = page.nextCursor;
      pages += 1;
    } while (after != null);
    expect(pages).toBe(2);
    expect(seen).toEqual(
      [YESTERDAY, before].flatMap((date) =>
        ["Arul", "Bala", "Nimiha"].map((name) => [date, name]),
      ),
    );

    const some = async (more: Record<string, string>) =>
      (await register(cookie, { ...range, ...more })).items.map(
        (row) => row.name,
      );
    expect(await some({ departmentId: f.planning })).toEqual([
      "Nimiha",
      "Nimiha",
    ]);
    expect(await some({ status: "absent", q: "arul" })).toEqual([]);
    expect(await some({ projectId: "none", status: "present" })).toEqual([
      "Arul",
      "Arul",
    ]);
    expect(await some({ q: "nobody" })).toEqual([]);

    // A member on Tower A alone sees its days, and cannot ask for others.
    const supervisor = await memberOnTower(f, {
      "labour.attendance": ["read"],
      "hrms.attendance": ["read"],
    });
    const own = await register(supervisor, range);
    expect(own.items.map((row) => row.name)).toEqual(["Bala", "Bala"]);
    expect(own.canExport).toBe(false);
    expect(
      (await register(supervisor, { ...range, projectId: "none" })).items,
    ).toEqual([]);
  });

  it("refuses a range that is backwards or longer than a year", async () => {
    const { company } = await fixtures();
    for (const [from, code] of [
      [addDays(TODAY, 1), "DATE_RANGE_INVALID"],
      [addDays(TODAY, -400), "DATE_RANGE_TOO_LONG"],
    ] as const) {
      const response = await getRegister(
        read(company.cookie, `${COMPANY}/register?from=${from}&to=${TODAY}`),
      );
      expect(response.status).toBe(StatusCodes.BAD_REQUEST);
      expect(await json(response)).toMatchObject({ code });
    }
  });

  it("downloads the list as Excel, with Attendance Export", async () => {
    const f = await fixtures();
    await workedDay(f, f.nimiha, YESTERDAY);
    const url = `${COMPANY}/register/export?from=${YESTERDAY}&to=${YESTERDAY}`;
    const viewer = await memberOnTower(f, {
      "labour.attendance": ["read"],
      "hrms.attendance": ["read"],
    });
    expect((await exportRegister(read(viewer, url))).status).toBe(
      StatusCodes.FORBIDDEN,
    );

    const response = await exportRegister(read(f.company.cookie, url));
    expect(response.status).toBe(StatusCodes.OK);
    expect(response.headers.get("content-disposition")).toContain(
      `attendance-${YESTERDAY}.xlsx`,
    );
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(await response.arrayBuffer());
    const sheet = workbook.getWorksheet("Attendance");
    // The viewer's own Employee ("Member") is on the list too.
    const rows = Array.from(
      { length: (sheet?.rowCount ?? 1) - 1 },
      (_, index) => sheet?.getRow(index + 2).values as unknown[],
    ).filter((row) => row[1] !== "Member");
    expect(rows.map((row) => [row[1], row[7]])).toEqual([
      ["Arul", "Not marked"],
      ["Bala", "Not marked"],
      ["Nimiha", "Present"],
    ]);
    expect(rows[2]?.slice(8, 10)).toEqual(["08:24", "18:57"]);
    expect(rows[2]?.[13]).toBe("Head Office");
  });

  it("lists the routes on /api/docs", async () => {
    const document = await json<{ paths: Record<string, unknown> }>(
      getOpenApi(),
    );
    for (const path of [
      "labour/company/register",
      "labour/company/register/export",
      "check-ins/employee-day",
    ])
      expect(document.paths).toHaveProperty([
        `/api/construction/labour/attendance/${path}`,
      ]);
  });
});
