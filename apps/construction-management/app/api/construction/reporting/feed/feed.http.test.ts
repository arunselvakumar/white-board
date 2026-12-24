import { prisma, type Prisma } from "@repo/construction-db";
import { describe, expect, it } from "vitest";

import { GET as getProjectActivity } from "@/app/api/construction/projects/projects/[id]/activity/route";
import { createCheckInHandlers } from "@/src/labour/infrastructure/check-in-factory";
import { FEED_TYPES } from "@/src/reporting/domain/feed-types";
import { RECORD_KINDS } from "@/src/reporting/domain/record-changes";
import type { Flag } from "@/src/shared-kernel/access";
import { addDays, todayIn } from "@/src/shared-kernel/calendar-date";
import { newId } from "@/src/shared-kernel/ids";
import {
  addProject,
  jsonRequest,
  memberWith,
  ownerWithCompany,
} from "@/test/companies";
import { moveEmployee, seededRoleId, seedEmployee } from "@/test/employees";
import { assignProjects, audited } from "@/test/feed";
import { pngBytes } from "@/test/files";
import { TEST_ORIGIN } from "@/test/sessions";

import type { ListConstructionReportingFeedResponseModel } from "./feed-models";
import { GET as getFeed } from "./route";

const API = `${TEST_ORIGIN}/api/construction`;
const TODAY = todayIn("Asia/Kolkata");
const day = (offset: number) => addDays(TODAY, offset);
const PHOTO = Buffer.from(pngBytes(2048)).toString("base64");

type Company = Awaited<ReturnType<typeof ownerWithCompany>>;
type Page = ListConstructionReportingFeedResponseModel;
type Entry = Page["items"][number];
type RecordEntry = Extract<Entry, { kind: "record" }>;

const FEED: Record<string, Flag[]> = {
  "reporting.feed": ["read"],
  "projects.project": ["read"],
};
const WITH_CHECK_INS: Record<string, Flag[]> = {
  ...FEED,
  "labour.attendance": ["read"],
};

/** An instant on the Company's wall clock (India, UTC+05:30). */
function at(date: string, time: string): Date {
  return new Date(`${date}T${time}:00+05:30`);
}

function get(cookie: string, query = ""): Promise<Response> {
  return getFeed(jsonRequest(`${API}/reporting/feed${query}`, cookie));
}

async function page(cookie: string, query = ""): Promise<Page> {
  const response = await get(cookie, query);
  if (response.status !== 200) throw new Error(await response.text());
  return (await response.json()) as Page;
}

/** Every page of the feed; `filter` like `type=people`. */
async function everything(cookie: string, filter = ""): Promise<Entry[]> {
  const entries: Entry[] = [];
  let cursor: string | null = null;
  do {
    const params = new URLSearchParams(filter);
    if (cursor != null) params.set("cursor", cursor);
    const next: Page = await page(cookie, `?${params.toString()}`);
    entries.push(...next.items);
    cursor = next.nextCursor;
  } while (cursor != null);
  return entries;
}

function records(entries: readonly Entry[]): RecordEntry[] {
  return entries.filter((entry) => entry.kind === "record");
}

/** An entry as the page reads it. */
function words(entry: Entry | undefined): string {
  if (entry == null) return "";
  switch (entry.kind) {
    case "employee_added":
      return `${names(entry)} added to ${entry.project.name}`;
    case "employee_removed":
      return `${names(entry)} removed from ${entry.project.name}`;
    case "employee_transferred":
      return `${names(entry)} transferred from ${entry.fromProject.name} to ${entry.toProject.name}`;
    case "check_in":
      return `${entry.person.name} ${entry.action} at ${entry.project?.name ?? "no Project"}`;
    case "record":
      return [
        entry.sentence.lead,
        entry.sentence.many ??
          (entry.sentence.named ? entry.records[0]?.name : null),
        entry.sentence.tail,
      ]
        .filter((part) => part != null && part !== "")
        .join(" ");
  }
}

function names(entry: { employees: { name: string }[] }): string {
  return entry.employees.map((employee) => employee.name).join(", ");
}

async function memberOn(
  company: Company,
  permissions: Record<string, Flag[]>,
  projectIds: string[],
) {
  const member = await memberWith(company, permissions);
  await assignProjects(member.memberId, projectIds);
  return member;
}

/** As `DELETE …/projects/:id` leaves it: its history and members stay. */
async function deleteProject(company: Company, id: string): Promise<void> {
  await prisma.constructionProjectsProject.update({
    where: { id },
    data: { deletedAt: new Date(), deletedBy: company.userId },
  });
}

/**
 * Sky Towers, Palm Grove and Temple Works. Kumar joined Sky and was
 * transferred to Palm; Latha joined Temple and was transferred to Sky;
 * Ravi is on Temple; Office Anand is on no Project. Kumar checked in at
 * Sky, Ravi at Temple and Anand under no Project.
 */
async function company3() {
  const company = await ownerWithCompany();
  const { workspaceId, userId } = company;
  const [sky, palm, temple] = await Promise.all([
    addProject(workspaceId, userId, "Sky Towers"),
    addProject(workspaceId, userId, "Palm Grove"),
    addProject(workspaceId, userId, "Temple Works"),
  ]);
  const on = (name: string, projectIds: string[]) =>
    seedEmployee({
      workspaceId,
      name,
      joiningDate: day(-20),
      weeklyHolidays: [],
      projectIds,
      by: userId,
    });
  const kumar = await on("Kumar", [sky]);
  const latha = await on("Latha", [temple]);
  const ravi = await on("Ravi", [temple]);
  const anand = await on("Office Anand", []);
  const clock = { now: new Date() };
  const checkIns = createCheckInHandlers({ clock: () => clock.now });
  const checkIn = async (personId: string, projectId: string | null) => {
    await checkIns.record({
      workspaceId,
      userId,
      projectId,
      kind: "employee",
      personId,
      action: "check_in",
      photo: PHOTO,
      location: null,
    });
  };
  clock.now = at(day(-3), "09:00");
  await checkIn(kumar, sky);
  await checkIn(ravi, temple);
  await checkIn(anand, null);
  await moveEmployee({
    workspaceId,
    employeeId: kumar,
    fromProjectId: sky,
    toProjectId: palm,
    date: day(-2),
    by: userId,
  });
  await moveEmployee({
    workspaceId,
    employeeId: latha,
    fromProjectId: temple,
    toProjectId: sky,
    date: day(-1),
    by: userId,
  });
  return { ...company, sky, palm, temple, kumar, latha, ravi };
}

describe("the Feed's permissions (ADR CM-0080 §2)", () => {
  it("needs a Session, Feed Read and Project Read", async () => {
    const company = await ownerWithCompany();
    const [feedOnly, projectOnly] = await Promise.all([
      memberWith(company, { "reporting.feed": ["read"] }),
      memberWith(company, { "projects.project": ["read"] }),
    ]);
    expect((await get("")).status).toBe(401);
    expect((await get(feedOnly.cookie)).status).toBe(403);
    expect((await get(projectOnly.cookie)).status).toBe(403);
    expect((await get(company.cookie)).status).toBe(200);
  });

  it("refuses a broken cursor and dates back to front", async () => {
    const { cookie } = await ownerWithCompany();
    expect((await get(cookie, "?cursor=nonsense")).status).toBe(400);
    // A whole number, but no moment in time.
    const cursor = Buffer.from(
      JSON.stringify([TODAY, Number.MAX_SAFE_INTEGER, 1, newId()]),
    ).toString("base64url");
    expect((await get(cookie, `?cursor=${cursor}`)).status).toBe(400);
    expect((await get(cookie, `?from=${day(0)}&to=${day(-1)}`)).status).toBe(
      400,
    );
    expect((await get(cookie, "?type=everything")).status).toBe(400);
  });
});

describe("a Member's Feed", () => {
  it("gathers the Activity of the Projects they are on, and no other", async () => {
    const company = await company3();
    const member = await memberOn(company, WITH_CHECK_INS, [
      company.sky,
      company.palm,
    ]);

    const entries = await everything(member.cookie);
    expect(entries.map(words)).toEqual([
      "Latha transferred from Temple Works to Sky Towers",
      "Kumar transferred from Sky Towers to Palm Grove",
      "Kumar check_in at Sky Towers",
      "Kumar added to Sky Towers",
    ]);
    const latha = entries[0];
    expect(latha).toMatchObject({
      fromProject: { canOpen: false },
      toProject: { canOpen: true },
    });

    for (const projectId of [company.sky, company.palm]) {
      const [own, feed] = await Promise.all([
        getProjectActivity(
          jsonRequest(
            `${API}/projects/projects/${projectId}/activity`,
            member.cookie,
          ),
          { params: Promise.resolve({ id: projectId }) },
        ).then(async (response) => (await response.json()) as Page),
        everything(member.cookie, `projectId=${projectId}`),
      ]);
      const told = (items: readonly Entry[]) =>
        items.map(({ date, recordedAt, by }) => ({ date, recordedAt, by }));
      expect(own.items.length).toBeGreaterThan(0);
      expect(told(feed)).toEqual(told(own.items));
    }
  });

  it("shows nothing for a Project they are not on", async () => {
    const company = await company3();
    const member = await memberOn(company, WITH_CHECK_INS, [company.palm]);
    expect(
      await everything(member.cookie, `projectId=${company.temple}`),
    ).toEqual([]);
    // Not even the transfer that shows on the one they are on.
    expect(await everything(member.cookie, `projectId=${company.sky}`)).toEqual(
      [],
    );
    expect((await everything(member.cookie)).map(words)).toEqual([
      "Kumar transferred from Sky Towers to Palm Grove",
    ]);
  });

  it("shows nothing of a deleted Project they are still assigned to", async () => {
    const company = await company3();
    const member = await memberOn(company, WITH_CHECK_INS, [
      company.palm,
      company.temple,
    ]);
    await deleteProject(company, company.temple);
    expect((await everything(member.cookie)).map(words)).toEqual([
      "Kumar transferred from Sky Towers to Palm Grove",
    ]);
    expect(
      await everything(member.cookie, `projectId=${company.temple}`),
    ).toEqual([]);
    // The Owner keeps the whole history.
    expect(
      (await everything(company.cookie, "type=people")).map(words),
    ).toEqual(
      expect.arrayContaining([
        "Latha transferred from Temple Works to Sky Towers",
        "Ravi added to Temple Works",
      ]),
    );
  });

  it("is empty for a Member on no Project", async () => {
    const company = await company3();
    const member = await memberOn(company, WITH_CHECK_INS, []);
    expect(await everything(member.cookie)).toEqual([]);
  });

  it("leaves check-in entries out without Attendance Read", async () => {
    const company = await company3();
    const member = await memberOn(company, FEED, [company.sky, company.palm]);
    const kinds = (await everything(member.cookie)).map((entry) => entry.kind);
    expect(kinds).not.toContain("check_in");
    expect(kinds).toHaveLength(3);
    expect(await everything(member.cookie, "type=check_ins")).toEqual([]);
  });

  it("holds changes only to the kinds of record they may view, on their Projects", async () => {
    const company = await company3();
    const on = (projectId: string) => ({ projectId });
    const change = (entityType: string, after: Prisma.InputJsonObject) =>
      audited(company, { action: `${entityType}.updated`, entityType, after });
    await change("task", { name: "Slab", ...on(company.sky) });
    await change("task", { name: "Temple slab", ...on(company.temple) });
    await change("issue", { name: "Crack", ...on(company.sky) });
    await change("supplier", { name: "Ramco" });
    await change("role", { name: "Mason" });
    // No menu shows a Plan, and nobody has said which shows a Snag photo.
    await change("subscription", {});
    await change("snag_photo", { name: "S1", ...on(company.sky) });

    const told = async (permissions: Record<string, Flag[]>) => {
      const member = await memberOn(company, { ...FEED, ...permissions }, [
        company.sky,
      ]);
      return records(await everything(member.cookie))
        .map(words)
        .sort();
    };
    expect(await told({})).toEqual([]);
    expect(await told({ "tracking.tasks": ["read"] })).toEqual([]);
    expect(await told({ "tracking.tasks": ["read", "view_all"] })).toEqual([
      "updated Task Slab",
    ]);
    expect(
      await told({
        "tracking.issues": ["read", "view_all"],
        "masters.suppliers": ["read"],
      }),
    ).toEqual(["updated Issue Crack", "updated Supplier Ramco"]);
  });

  it("holds the changes they made themselves where they may not view all", async () => {
    const company = await company3();
    const permissions: Record<string, Flag[]> = {
      ...FEED,
      "finance.petty_cash": ["read"],
    };
    const member = await memberOn(company, permissions, [company.sky]);
    const voucher = (number: string, by: string) =>
      audited(company, {
        action: "petty_cash_voucher.created",
        entityType: "petty_cash_voucher",
        after: { number, projectId: company.sky },
        by,
      });
    await voucher("PC/1", company.userId);
    await voucher("PC/2", member.userId);
    const told = async (cookie: string) =>
      records(await everything(cookie, "type=payments")).map(words);
    expect(await told(member.cookie)).toEqual([
      "added Petty Cash Voucher PC/2",
    ]);
    const all = await memberOn(
      company,
      { ...permissions, "finance.petty_cash": ["read", "view_all"] },
      [company.sky],
    );
    expect(await told(all.cookie)).toHaveLength(2);
  });

  it("holds sign-ins and people's accounts only with View on Team Members", async () => {
    const company = await company3();
    await audited(company, {
      action: "team_member.signed_in",
      entityType: "team_member",
    });
    const [without, viewer] = await Promise.all([
      memberOn(company, FEED, [company.sky]),
      memberOn(company, { ...FEED, "organization.team_members": ["read"] }, [
        company.sky,
      ]),
    ]);
    expect(await everything(without.cookie, "type=sign_ins")).toEqual([]);
    const seen = records(await everything(viewer.cookie, "type=sign_ins"));
    expect(seen.map(words)).toContain("signed in");
    // They are nobody's Project's.
    expect(
      await everything(viewer.cookie, `type=sign_ins&projectId=${company.sky}`),
    ).toEqual([]);
  });
});

describe("the Owner's Feed", () => {
  it("holds every Project's Activity and check-ins under no Project", async () => {
    const company = await company3();
    const team = await everything(company.cookie, "type=people");
    const moves = team.filter((entry) => entry.kind !== "record");
    expect(moves.map(words).sort()).toEqual([
      "Kumar added to Sky Towers",
      "Kumar transferred from Sky Towers to Palm Grove",
      "Latha added to Temple Works",
      "Latha transferred from Temple Works to Sky Towers",
      "Ravi added to Temple Works",
    ]);
    const checkIns = await everything(company.cookie, "type=check_ins");
    expect(checkIns.map(words).sort()).toEqual([
      "Kumar check_in at Sky Towers",
      "Office Anand check_in at no Project",
      "Ravi check_in at Temple Works",
    ]);
    // Asked for one Project, those under none are left out.
    expect(
      (
        await everything(
          company.cookie,
          `type=check_ins&projectId=${company.sky}`,
        )
      ).map(words),
    ).toEqual(["Kumar check_in at Sky Towers"]);
  });

  it("holds every recorded change, in words, with the record and its Project", async () => {
    const company = await company3();
    const contractor = newId();
    await prisma.constructionMastersContractor.create({
      data: {
        id: contractor,
        workspaceId: company.workspaceId,
        name: "Sri Balaji Constructions",
        createdBy: company.userId,
        updatedBy: company.userId,
      },
    });
    await audited(company, {
      action: "contractor.created",
      entityType: "contractor",
      entityId: contractor,
      after: { name: "Balaji" },
    });
    await audited(company, {
      action: "project.document_added",
      entityType: "project",
      entityId: company.sky,
      after: { fileName: "plan.pdf" },
    });
    // The task's row is gone: its name and Project come from the change.
    await audited(company, {
      action: "task.deleted",
      entityType: "task",
      before: { name: "Slab casting", projectId: company.sky },
    });
    await audited(company, {
      action: "hrms_settings.updated",
      entityType: "hrms_settings",
      entityId: company.workspaceId,
    });
    const [settings, task, document, created] = records(
      await everything(company.cookie),
    );

    expect(words(settings)).toBe("updated Attendance and leave settings");
    expect(settings).toMatchObject({ records: [], project: null });

    expect(words(task)).toBe("deleted Task Slab casting");
    expect(task).toMatchObject({
      area: "tracking",
      by: "Arun Selva Kumar",
      records: [{ kind: "task", canOpen: false }],
      project: { name: "Sky Towers", canOpen: true },
    });

    expect(words(document)).toBe("added a document to Project Sky Towers");
    expect(document).toMatchObject({ note: "plan.pdf", project: null });

    // The record's name now, not when it changed.
    expect(words(created)).toBe("added Contractor Sri Balaji Constructions");
    expect(created).toMatchObject({
      records: [{ id: contractor, canOpen: true, projectId: null }],
    });
  });

  it("shows what one command did to several records as one entry", async () => {
    const company = await company3();
    const when = at(day(-1), "11:00");
    for (const name of ["Slab", "Beam", "Column"])
      await audited(company, {
        action: "task.completed",
        entityType: "task",
        after: { name, projectId: company.sky, date: day(-1) },
        at: when,
      });
    await audited(company, {
      action: "task.completed",
      entityType: "task",
      after: { name: "Plaster" },
      at: at(day(-1), "11:01"),
    });
    const [plaster, batch] = records(
      await everything(company.cookie, "type=site_work"),
    );
    expect(words(plaster)).toBe("completed Task Plaster");
    expect(words(batch)).toBe("completed 3 Tasks");
    expect(batch?.records.map((record) => record.name)).toEqual([
      "Beam",
      "Column",
      "Slab",
    ]);
    expect(batch?.project?.name).toBe("Sky Towers");
  });

  it("names a deleted Project's record without a page to open", async () => {
    const company = await company3();
    const id = newId();
    await prisma.constructionTrackingTask.create({
      data: {
        id,
        workspaceId: company.workspaceId,
        projectId: company.sky,
        taskNo: 1,
        sortOrder: 1,
        name: "Slab",
        createdBy: company.userId,
        updatedBy: company.userId,
      },
    });
    await audited(company, {
      action: "task.created",
      entityType: "task",
      entityId: id,
    });
    const told = async () =>
      records(await everything(company.cookie, "type=site_work"));
    expect(await told()).toMatchObject([
      { records: [{ name: "Slab", projectId: company.sky }] },
    ]);
    await deleteProject(company, company.sky);
    expect(await told()).toMatchObject([
      {
        records: [{ name: "Slab", projectId: null }],
        project: { name: "Sky Towers", canOpen: false },
      },
    ]);
  });

  it("shows no one Project for a batch across several, whatever was changed twice", async () => {
    const company = await company3();
    const when = at(day(-1), "11:00");
    const [slab, beam] = [newId(), newId()];
    const file = (documentId: string, projectId: string) =>
      audited(company, {
        action: "tracking_document_file.added",
        entityType: "tracking_document_file",
        after: { documentType: "task", documentId, projectId },
        at: when,
      });
    await file(beam, company.palm);
    await file(slab, company.sky);
    await file(slab, company.sky);
    const [entry] = records(await everything(company.cookie, "type=site_work"));
    expect(words(entry)).toBe("added a file to 2 Tasks");
    expect(entry?.project).toBeNull();
  });

  it("filters recorded changes by Type, Project and dates", async () => {
    const company = await company3();
    const worksheet = (projectId: string, number: string, when: Date) =>
      audited(company, {
        action: "worksheet.approved",
        entityType: "worksheet",
        after: { number, projectId },
        at: when,
      });
    // One minute apart around the Company's midnight, which is not UTC's.
    await worksheet(company.sky, "WS/1", at(day(-2), "23:59"));
    await worksheet(company.sky, "WS/2", at(day(-1), "00:00"));
    await worksheet(company.palm, "WS/3", at(day(-1), "00:01"));
    const told = async (filter: string) =>
      records(await everything(company.cookie, filter)).map(words);

    expect(await told("type=site_work")).toEqual([
      "approved Worksheet WS/3",
      "approved Worksheet WS/2",
      "approved Worksheet WS/1",
    ]);
    expect(await told("type=materials")).toEqual([]);
    // Creating the Company made the Owner an Employee.
    expect(await told("type=people")).toEqual([
      "added Employee Arun Selva Kumar",
    ]);
    expect(await told(`type=site_work&projectId=${company.sky}`)).toEqual([
      "approved Worksheet WS/2",
      "approved Worksheet WS/1",
    ]);
    expect(await told(`type=site_work&to=${day(-2)}`)).toEqual([
      "approved Worksheet WS/1",
    ]);
    expect(await told(`type=site_work&from=${day(-1)}`)).toEqual([
      "approved Worksheet WS/3",
      "approved Worksheet WS/2",
    ]);
  });

  it("finds a Project's changes by the record, when the change does not name it", async () => {
    const company = await company3();
    const location = async (projectId: string, name: string) => {
      const id = newId();
      await prisma.constructionProjectsLocation.create({
        data: {
          id,
          workspaceId: company.workspaceId,
          projectId,
          name,
          position: 1,
          createdBy: company.userId,
          updatedBy: company.userId,
        },
      });
      await audited(company, {
        action: "location.moved",
        entityType: "location",
        entityId: id,
      });
    };
    await location(company.sky, "Block A");
    await location(company.palm, "Block P");
    expect(
      records(await everything(company.cookie, `projectId=${company.sky}`)).map(
        words,
      ),
    ).toEqual(["moved Location Block A"]);
  });

  it("finds minimum stock by the Project it was set for", async () => {
    const company = await company3();
    const minimum = (kind: string, id: string) =>
      audited(company, {
        action: "stock_settings.updated",
        entityType: "stock_setting",
        after: { location: { kind, id }, minStockQty: "5.000" },
      });
    await minimum("project", company.sky);
    await minimum("project", company.palm);
    await minimum("store", newId());
    expect(
      await everything(
        company.cookie,
        `type=materials&projectId=${company.sky}`,
      ),
    ).toHaveLength(1);
  });

  it("asks for every kind of record in every area", async () => {
    const company = await company3();
    for (const [entityType] of Object.entries(RECORD_KINDS))
      await audited(company, { action: `${entityType}.updated`, entityType });
    const kinds = new Set<string>();
    for (const type of FEED_TYPES)
      if (type !== "all" && type !== "check_ins")
        for (const entry of records(
          await everything(company.cookie, `type=${type}`),
        ))
          kinds.add(entry.sentence.lead);
    expect(kinds.size).toBeGreaterThan(60);
  });

  it("leaves out what the app did by itself, personal settings and what is shown another way", async () => {
    const company = await company3();
    const shown = records(await everything(company.cookie)).length;
    const hidden = [
      { action: "role.updated", entityType: "role", by: "system" },
      { action: "project.pinned", entityType: "project" },
      { action: "employee.transferred", entityType: "employee" },
      { action: "check_in.recorded", entityType: "check_in" },
      {
        action: "labour_attendance.marked",
        entityType: "labour_attendance",
        after: { fromCheckIn: true },
      },
    ];
    for (const change of hidden) await audited(company, change);
    expect(records(await everything(company.cookie))).toHaveLength(shown);
    await audited(company, {
      action: "labour_attendance.cleared",
      entityType: "labour_attendance",
    });
    expect(records(await everything(company.cookie))).toHaveLength(shown + 1);
  });

  it("says which Role someone new was given", async () => {
    const company = await company3();
    const roleId = await seededRoleId(company.workspaceId, "Site Engineer");
    // The two ways a command records that there was nothing before.
    for (const before of [undefined, {}])
      await audited(company, {
        action: "employee.created",
        entityType: "employee",
        entityId: company.kumar,
        before,
        after: { name: "Kumar", roleId },
      });
    const added = records(
      await everything(company.cookie, "type=people"),
    ).filter((entry) => words(entry) === "added Employee Kumar");
    const role = { label: "Role", from: null, to: "Site Engineer" };
    expect(added.map((entry) => entry.changed)).toEqual([
      [expect.objectContaining(role)],
      [expect.objectContaining(role)],
    ]);
  });

  it("returns names, never the rest of what a change recorded", async () => {
    const company = await company3();
    await audited(company, {
      action: "employee.updated",
      entityType: "employee",
      entityId: company.kumar,
      before: { name: "Kumar", wagePerDay: 71_234, aadhaar: "999911112222" },
      after: { name: "Kumar", wagePerDay: 81_234, pan: "ABCDE1234F" },
    });
    const text = await (await get(company.cookie)).text();
    expect(text).toContain("Kumar");
    for (const secret of ["71234", "81234", "999911112222", "ABCDE1234F"])
      expect(text).not.toContain(secret);
  });

  it("pages through mixed entries without losing or repeating one", async () => {
    const company = await company3();
    const tag = (name: string, when: Date) =>
      audited(company, {
        action: "tag.created",
        entityType: "tag",
        after: { name },
        at: when,
      });
    // More than a page of changes on the days after the team changes…
    for (let index = 0; index < 40; index += 1)
      await tag(
        `New ${String(index)}`,
        at(day(-1 - (index % 4)), `10:${String(10 + index)}`),
      );
    // …which are recorded now but dated five days ago, and more than a page
    // themselves, so a page ends on one…
    const [from, to] = [company.temple, company.palm];
    for (let index = 0; index < 32; index += 1)
      await moveEmployee({
        workspaceId: company.workspaceId,
        employeeId: company.ravi,
        fromProjectId: index % 2 === 0 ? from : to,
        toProjectId: index % 2 === 0 ? to : from,
        date: day(-5),
        by: company.userId,
      });
    // …and older changes, which must still follow.
    for (let index = 0; index < 40; index += 1)
      await tag(
        `Old ${String(index)}`,
        at(day(-5 - (index % 4)), `10:${String(10 + index)}`),
      );
    const entries = await everything(company.cookie);
    const ids = entries.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);
    const tags = records(entries)
      .filter((entry) => entry.records[0]?.kind === "tag")
      .flatMap((entry) => entry.records);
    expect(tags).toHaveLength(80);
    expect(
      entries.filter((entry) => entry.kind === "employee_transferred"),
    ).toHaveLength(34);
    const dates = entries.map((entry) => entry.date);
    expect(dates).toEqual([...dates].sort().reverse());
  });

  it("stays inside the Company", async () => {
    const [mine, other] = await Promise.all([company3(), company3()]);
    await audited(other, {
      action: "tag.created",
      entityType: "tag",
      after: { name: "Theirs" },
    });
    const text = JSON.stringify(await everything(mine.cookie));
    expect(text).not.toContain("Theirs");
    expect(text).not.toContain(other.sky);
    expect(await everything(mine.cookie, `projectId=${other.sky}`)).toEqual([]);
  });
});
