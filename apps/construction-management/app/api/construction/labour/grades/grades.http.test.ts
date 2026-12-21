import { prisma } from "@repo/construction-db";
import ExcelJS from "exceljs";
import { StatusCodes } from "http-status-codes";
import { describe, expect, it } from "vitest";

import { GET as getOpenApi } from "@/app/api/openapi.json/route";
import type { Flag } from "@/src/shared-kernel/access";
import { jsonRequest, memberWith, ownerWithCompany } from "@/test/companies";
import { seedEmployee, seededRoleId } from "@/test/employees";
import { TEST_ORIGIN } from "@/test/sessions";

import { POST as deleteEmployee } from "../employees/[id]/delete/route";
import { GET as getEmployee } from "../employees/[id]/route";
import { POST as updateEmployee } from "../employees/[id]/update/route";
import { GET as exportEmployees } from "../employees/export/route";
import { GET as importTemplate } from "../employees/import-template/route";
import { POST as importEmployees } from "../employees/import/route";
import {
  GET as listEmployees,
  POST as createEmployee,
} from "../employees/route";
import { POST as deleteGrade } from "./[id]/delete/route";
import { POST as updateGrade } from "./[id]/update/route";
import { GET as listGrades, POST as createGrade } from "./route";
import { POST as addStandard } from "./standard/route";

const BASE = `${TEST_ORIGIN}/api/construction/labour/grades`;
const EMPLOYEES = `${TEST_ORIGIN}/api/construction/labour/employees`;

type Level = { id: string; name: string; experience: string | null };
type Grade = {
  id: string;
  name: string;
  description: string | null;
  levels: Level[];
  employeeCount: number;
  updatedAt: string;
};
type Employee = {
  id: string;
  name: string;
  role: { id: string };
  joiningDate: string;
  wageType: string;
  grade: { id: string; name: string; description: string | null } | null;
  gradeLevel: { id: string; name: string } | null;
  updatedAt: string;
};
type Company = Awaited<ReturnType<typeof ownerWithCompany>>;

async function json<T>(response: Response): Promise<T> {
  return (await response.json()) as T;
}

async function refusal(response: Response) {
  const body = await json<{ code: string; details?: unknown }>(response);
  return { status: response.status, code: body.code, details: body.details };
}

function params(id: string) {
  return { params: Promise.resolve({ id }) };
}

async function list(cookie: string): Promise<Grade[]> {
  const response = await listGrades(jsonRequest(BASE, cookie));
  expect(response.status).toBe(StatusCodes.OK);
  return (await json<{ items: Grade[] }>(response)).items;
}

function create(cookie: string, body: Record<string, unknown>) {
  return createGrade(jsonRequest(BASE, cookie, { levels: [], ...body }));
}

async function created(cookie: string, body: Record<string, unknown>) {
  const response = await create(cookie, body);
  expect(response.status).toBe(StatusCodes.CREATED);
  return json<Grade>(response);
}

function update(cookie: string, grade: Grade, body: Record<string, unknown>) {
  return updateGrade(
    jsonRequest(`${BASE}/${grade.id}/update`, cookie, {
      name: grade.name,
      description: grade.description,
      levels: grade.levels,
      expectedUpdatedAt: grade.updatedAt,
      ...body,
    }),
    params(grade.id),
  );
}

function remove(cookie: string, id: string) {
  return deleteGrade(
    jsonRequest(`${BASE}/${id}/delete`, cookie, {}),
    params(id),
  );
}

async function addEmployee(company: Company, body: Record<string, unknown>) {
  return createEmployee(
    jsonRequest(EMPLOYEES, company.cookie, {
      name: "Murugan",
      roleId: await seededRoleId(company.workspaceId),
      joiningDate: "2026-09-01",
      wageType: "daily",
      wagePerDay: 80_000,
      overtimeWagePerHour: 0,
      ...body,
    }),
  );
}

async function addedEmployee(company: Company, body: Record<string, unknown>) {
  const response = await addEmployee(company, body);
  expect(response.status).toBe(StatusCodes.CREATED);
  return json<Employee>(response);
}

function editEmployee(
  cookie: string,
  employee: Employee,
  body: Record<string, unknown>,
) {
  return updateEmployee(
    jsonRequest(`${EMPLOYEES}/${employee.id}/update`, cookie, {
      name: employee.name,
      roleId: employee.role.id,
      joiningDate: employee.joiningDate,
      wageType: employee.wageType,
      expectedUpdatedAt: employee.updatedAt,
      ...body,
    }),
    params(employee.id),
  );
}

function levelNamed(grade: Grade | undefined, name: string): Level {
  const level = grade?.levels.find((item) => item.name === name);
  if (level == null) throw new Error(`No Level ${name}`);
  return level;
}

describe("Grades HTTP (ADR CM-0056)", () => {
  it("is 401 without a Session", async () => {
    const response = await listGrades(new Request(BASE));
    expect(response.status).toBe(StatusCodes.UNAUTHORIZED);
  });

  it("starts with none, and adds the standard set once", async () => {
    const owner = await ownerWithCompany();
    expect(await list(owner.cookie)).toEqual([]);
    const url = `${BASE}/standard`;
    const added = await addStandard(jsonRequest(url, owner.cookie, {}));
    expect(added.status).toBe(StatusCodes.CREATED);
    const grades = await list(owner.cookie);
    expect(grades.map((grade) => grade.name)).toEqual([
      "G1",
      "G2",
      "G3",
      "G4",
      "G5",
      "G6",
      "G7",
      "G8",
    ]);
    expect(grades.flatMap((grade) => grade.levels)).toHaveLength(32);
    expect(
      await refusal(await addStandard(jsonRequest(url, owner.cookie, {}))),
    ).toMatchObject({ status: StatusCodes.CONFLICT, code: "GRADES_EXIST" });
  });

  it("adds, edits and deletes a Grade with its Levels, audited", async () => {
    const owner = await ownerWithCompany();
    await created(owner.cookie, { name: "G10" });
    const grade = await created(owner.cookie, {
      name: " G7 ",
      description: "Skilled worker",
      levels: [{ name: "L2", experience: "1 to 2 years" }, { name: "L1" }],
    });
    expect(grade).toMatchObject({ name: "G7", employeeCount: 0 });
    expect(grade.levels.map((level) => level.name)).toEqual(["L1", "L2"]);
    expect((await list(owner.cookie)).map((item) => item.name)).toEqual([
      "G7",
      "G10",
    ]);

    // Swaps the two names, adds a third; ids follow their Level.
    const [l1, l2] = grade.levels;
    const edited = await update(owner.cookie, grade, {
      description: null,
      levels: [{ ...l1, name: "L2" }, { ...l2, name: "L1" }, { name: "L3" }],
    });
    expect(edited.status).toBe(StatusCodes.OK);
    const next = await json<Grade>(edited);
    expect(next.description).toBeNull();
    expect(next.levels.map(({ id, name }) => [id, name]).slice(0, 2)).toEqual([
      [l2?.id, "L1"],
      [l1?.id, "L2"],
    ]);
    expect(next.levels).toHaveLength(3);
    expect(await refusal(await update(owner.cookie, grade, {}))).toMatchObject({
      status: StatusCodes.CONFLICT,
      code: "STALE_GRADE",
    });

    // A removed Level's name is free again.
    const fewer = await json<Grade>(
      await update(owner.cookie, next, { levels: [{ name: "L1" }] }),
    );
    expect(fewer.levels).toHaveLength(1);

    expect((await remove(owner.cookie, grade.id)).status).toBe(
      StatusCodes.NO_CONTENT,
    );
    expect((await list(owner.cookie)).map((item) => item.name)).toEqual([
      "G10",
    ]);
    await created(owner.cookie, { name: "g7" });
    const actions = await prisma.constructionOrganizationAuditEvent.findMany({
      where: { workspaceId: owner.workspaceId, entityId: grade.id },
      orderBy: { occurredAt: "asc" },
      select: { action: true },
    });
    expect(actions.map((event) => event.action)).toEqual([
      "grade.created",
      "grade.updated",
      "grade.updated",
      "grade.deleted",
    ]);
  });

  it("refuses a taken name in any case, and a repeated Level", async () => {
    const owner = await ownerWithCompany();
    await created(owner.cookie, { name: "G7" });
    const other = await created(owner.cookie, { name: "G8" });
    expect(
      await refusal(await create(owner.cookie, { name: "g7" })),
    ).toMatchObject({ status: StatusCodes.CONFLICT, code: "GRADE_NAME_TAKEN" });
    expect(
      await refusal(await update(owner.cookie, other, { name: "g7" })),
    ).toMatchObject({ status: StatusCodes.CONFLICT, code: "GRADE_NAME_TAKEN" });
    expect(
      await refusal(
        await create(owner.cookie, {
          name: "G9",
          levels: [{ name: "L1" }, { name: "l1" }],
        }),
      ),
    ).toMatchObject({
      status: StatusCodes.BAD_REQUEST,
      code: "GRADE_LEVEL_DUPLICATE",
      details: { level: 1 },
    });
  });

  it("follows the Employees cells, and keeps Companies apart", async () => {
    const owner = await ownerWithCompany();
    const grade = await created(owner.cookie, {
      name: "G7",
      levels: [{ name: "L1" }],
    });
    const memberOf = (flags: Flag[]) =>
      memberWith(owner, { "masters.labours": flags });
    const reader = await memberOf(["read"]);
    expect(await list(reader.cookie)).toHaveLength(1);
    for (const refused of [
      await create(reader.cookie, { name: "G8" }),
      await update(reader.cookie, grade, {}),
      await remove(reader.cookie, grade.id),
      await addStandard(jsonRequest(`${BASE}/standard`, reader.cookie, {})),
    ])
      expect(refused.status).toBe(StatusCodes.FORBIDDEN);
    const none = await memberWith(owner, {});
    expect((await listGrades(jsonRequest(BASE, none.cookie))).status).toBe(
      StatusCodes.FORBIDDEN,
    );

    const other = await ownerWithCompany();
    expect(await list(other.cookie)).toEqual([]);
    expect((await update(other.cookie, grade, {})).status).toBe(
      StatusCodes.NOT_FOUND,
    );
    expect((await remove(other.cookie, grade.id)).status).toBe(
      StatusCodes.NOT_FOUND,
    );
    expect(
      await refusal(await addEmployee(other, { gradeId: grade.id })),
    ).toMatchObject({
      status: StatusCodes.BAD_REQUEST,
      code: "GRADE_NOT_FOUND",
      details: { field: "gradeId" },
    });
  });

  it("is optional on an Employee, kept by an edit that leaves it out, and filters the list", async () => {
    const owner = await ownerWithCompany();
    const g7 = await created(owner.cookie, {
      name: "G7",
      description: "Skilled worker",
      levels: [{ name: "L1" }, { name: "L2" }],
    });
    const g8 = await created(owner.cookie, {
      name: "G8",
      levels: [{ name: "L1" }],
    });
    const plain = await addedEmployee(owner, { name: "Plain" });
    expect(plain).toMatchObject({ grade: null, gradeLevel: null });

    const murugan = await addedEmployee(owner, {
      gradeId: g7.id,
      gradeLevelId: levelNamed(g7, "L2").id,
    });
    expect(murugan).toMatchObject({
      grade: { id: g7.id, name: "G7", description: "Skilled worker" },
      gradeLevel: { name: "L2" },
    });
    const kept = await json<Employee>(
      await editEmployee(owner.cookie, murugan, { name: "Murugan S" }),
    );
    expect(kept.gradeLevel?.name).toBe("L2");
    expect(
      await refusal(
        await editEmployee(owner.cookie, kept, {
          gradeLevelId: levelNamed(g8, "L1").id,
        }),
      ),
    ).toMatchObject({
      status: StatusCodes.BAD_REQUEST,
      code: "GRADE_LEVEL_NOT_FOUND",
      details: { field: "gradeLevelId" },
    });

    const search = async (gradeId: string) =>
      (
        await json<{ items: Employee[] }>(
          await listEmployees(
            jsonRequest(`${EMPLOYEES}?gradeId=${gradeId}`, owner.cookie),
          ),
        )
      ).items.map((item) => item.name);
    expect(await search(g7.id)).toEqual(["Murugan S"]);
    expect(await search(g8.id)).toEqual([]);

    const moved = await json<Employee>(
      await editEmployee(owner.cookie, kept, { gradeId: g8.id }),
    );
    expect(moved).toMatchObject({ grade: { name: "G8" }, gradeLevel: null });
    const cleared = await json<Employee>(
      await editEmployee(owner.cookie, moved, { gradeId: null }),
    );
    expect(cleared).toMatchObject({ grade: null, gradeLevel: null });
  });

  it("keeps a Grade or Level while live Employees are on it", async () => {
    const owner = await ownerWithCompany();
    const grade = await created(owner.cookie, {
      name: "G7",
      levels: [{ name: "L1" }, { name: "L2" }],
    });
    const murugan = await addedEmployee(owner, {
      gradeId: grade.id,
      gradeLevelId: levelNamed(grade, "L1").id,
    });
    expect((await list(owner.cookie))[0]?.employeeCount).toBe(1);
    expect(await refusal(await remove(owner.cookie, grade.id))).toMatchObject({
      status: StatusCodes.CONFLICT,
      code: "GRADE_IN_USE",
      details: { employeeCount: 1 },
    });
    expect(
      await refusal(
        await update(owner.cookie, grade, {
          levels: [levelNamed(grade, "L2")],
        }),
      ),
    ).toMatchObject({
      status: StatusCodes.CONFLICT,
      code: "GRADE_LEVEL_IN_USE",
      details: { employeeCount: 1 },
    });
    // Nothing was written by the refusals; a rename shows on the Employee.
    const renamed = await json<Grade>(
      await update(owner.cookie, grade, {
        name: "Grade 7",
        levels: [levelNamed(grade, "L1")],
      }),
    );
    expect(renamed.levels).toHaveLength(1);
    const read = await json<Employee>(
      await getEmployee(
        jsonRequest(`${EMPLOYEES}/${murugan.id}`, owner.cookie),
        params(murugan.id),
      ),
    );
    expect(read).toMatchObject({
      grade: { name: "Grade 7" },
      gradeLevel: { name: "L1" },
    });
    // Deleted Employees do not hold it.
    await deleteEmployee(
      jsonRequest(`${EMPLOYEES}/${murugan.id}/delete`, owner.cookie, {}),
      params(murugan.id),
    );
    expect((await remove(owner.cookie, grade.id)).status).toBe(
      StatusCodes.NO_CONTENT,
    );
  });

  it("never leaves an Employee on a Grade deleted at the same moment", async () => {
    const owner = await ownerWithCompany();
    for (let round = 0; round < 5; round += 1) {
      const grade = await created(owner.cookie, { name: `R${String(round)}` });
      const [added, removed] = await Promise.all([
        addEmployee(owner, { gradeId: grade.id }),
        remove(owner.cookie, grade.id),
      ]);
      const [live, employees] = await Promise.all([
        prisma.constructionLabourGrade.count({
          where: { id: grade.id, deletedAt: null },
        }),
        prisma.constructionLabourEmployee.count({
          where: { gradeId: grade.id, deletedAt: null },
        }),
      ]);
      expect([added.status, removed.status, employees, live]).toSatisfy(
        ([add, del, on, left]: number[]) =>
          (add === StatusCodes.CREATED &&
            del === StatusCodes.CONFLICT &&
            on === 1 &&
            left === 1) ||
          (add === StatusCodes.BAD_REQUEST &&
            del === StatusCodes.NO_CONTENT &&
            on === 0 &&
            left === 0),
      );
    }
  });

  it("is held by the database too: no Level without its own Grade", async () => {
    const owner = await ownerWithCompany();
    const g7 = await created(owner.cookie, {
      name: "G7",
      levels: [{ name: "L1" }],
    });
    const g8 = await created(owner.cookie, { name: "G8" });
    const id = await seedEmployee({ workspaceId: owner.workspaceId });
    const gradeLevelId = levelNamed(g7, "L1").id;
    for (const gradeId of [null, g8.id])
      await expect(
        prisma.constructionLabourEmployee.updateMany({
          where: { id },
          data: { gradeId, gradeLevelId },
        }),
      ).rejects.toThrow();
  });

  it("goes through Excel: template, import and export (ADR CM-0056 §3)", async () => {
    const owner = await ownerWithCompany();
    await created(owner.cookie, { name: "G7", levels: [{ name: "L1" }] });
    const open = async (response: Response) => {
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(await response.arrayBuffer());
      return workbook;
    };
    const template = await open(
      await importTemplate(
        jsonRequest(`${EMPLOYEES}/import-template`, owner.cookie),
      ),
    );
    const titles: string[] = [];
    template
      .getWorksheet("Lists")
      ?.getRow(1)
      .eachCell((cell) => titles.push(cell.text));
    const choices: string[] = [];
    template
      .getWorksheet("Lists")
      ?.getColumn(titles.indexOf("Grade Levels") + 1)
      .eachCell((cell) => choices.push(cell.text));
    expect(choices.filter(Boolean)).toEqual(["Grade Levels", "G7", "G7-L1"]);

    const sheet = template.getWorksheet("Employees");
    if (sheet == null) throw new Error("No Employees sheet");
    const headers: string[] = [];
    sheet.getRow(1).eachCell((cell) => headers.push(cell.text));
    const column = headers.indexOf("Grade Level") + 1;
    expect(column).toBeGreaterThan(0);
    const send = async (gradeLevel: string) => {
      sheet.getRow(2).getCell(column).value = gradeLevel;
      const bytes = new Uint8Array(await template.xlsx.writeBuffer());
      return importEmployees(
        new Request(`${EMPLOYEES}/import?dryRun=false`, {
          method: "POST",
          headers: {
            cookie: owner.cookie,
            "content-type":
              "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          },
          body: bytes,
        }),
      );
    };
    const unknown = await send("G9-L1");
    expect(unknown.status).toBe(StatusCodes.BAD_REQUEST);
    expect(JSON.stringify(await unknown.json())).toContain(
      "GRADE_LEVEL_NOT_FOUND",
    );
    expect((await send("g7-l1")).status).toBe(StatusCodes.CREATED);

    const exported = (
      await open(
        await exportEmployees(jsonRequest(`${EMPLOYEES}/export`, owner.cookie)),
      )
    ).getWorksheet("Employees");
    // The Owner's Employee is exported too (ADR CM-0061 §4), with no Grade.
    const levels: unknown[] = [];
    exported?.eachRow((row, at) => {
      if (at > 1) levels.push(row.getCell(column).value);
    });
    expect(levels.filter((value) => value != null)).toEqual(["G7-L1"]);
  });

  it("is listed in OpenAPI", async () => {
    const document = await json<{ paths: Record<string, unknown> }>(
      getOpenApi(),
    );
    for (const path of ["", "/standard", "/{id}/update", "/{id}/delete"])
      expect(document.paths).toHaveProperty([
        `/api/construction/labour/grades${path}`,
      ]);
  });
});
