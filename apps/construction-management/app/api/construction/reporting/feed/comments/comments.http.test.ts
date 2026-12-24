import { StatusCodes } from "http-status-codes";
import { describe, expect, it } from "vitest";

import { GET as getProjectActivity } from "@/app/api/construction/projects/projects/[id]/activity/route";
import type { Flag } from "@/src/shared-kernel/access";
import {
  addProject,
  givePlan,
  jsonRequest,
  memberWith,
  ownerWithCompany,
} from "@/test/companies";
import { assignProjects, audited } from "@/test/feed";
import { TEST_ORIGIN } from "@/test/sessions";

import type { ConstructionReportingFeedCommentResponseModel } from "../entry-models";
import type { ListConstructionReportingFeedResponseModel } from "../feed-models";
import { GET as getFeed } from "../route";
import { POST as deleteComment } from "./[id]/delete/route";
import { GET as getThread, POST as addComment } from "./route";

const API = `${TEST_ORIGIN}/api/construction`;
const COMMENTS = `${API}/reporting/feed/comments`;

type Comment = ConstructionReportingFeedCommentResponseModel;
type Entries = ListConstructionReportingFeedResponseModel["items"];

const SITE: Record<string, Flag[]> = {
  "projects.project": ["read"],
  "tracking.tasks": ["read", "view_all"],
};
const SITE_FEED: Record<string, Flag[]> = {
  ...SITE,
  "reporting.feed": ["read"],
};

async function feed(cookie: string): Promise<Entries> {
  const response = await getFeed(jsonRequest(`${API}/reporting/feed`, cookie));
  return ((await response.json()) as { items: Entries }).items;
}

async function projectActivity(cookie: string, id: string): Promise<Entries> {
  const response = await getProjectActivity(
    jsonRequest(`${API}/projects/projects/${id}/activity`, cookie),
    { params: Promise.resolve({ id }) },
  );
  return ((await response.json()) as { items: Entries }).items;
}

const write = (cookie: string, entryId: string, body: string) =>
  addComment(jsonRequest(COMMENTS, cookie, { entryId, body }));

const read = (cookie: string, entryId: string) =>
  getThread(
    jsonRequest(`${COMMENTS}?entryId=${encodeURIComponent(entryId)}`, cookie),
  );

const remove = (cookie: string, id: string) =>
  deleteComment(jsonRequest(`${COMMENTS}/${id}/delete`, cookie, {}), {
    params: Promise.resolve({ id }),
  });

async function thread(cookie: string, entryId: string): Promise<Comment[]> {
  const response = await read(cookie, entryId);
  expect(response.status).toBe(StatusCodes.OK);
  return ((await response.json()) as { items: Comment[] }).items;
}

async function added(
  cookie: string,
  entryId: string,
  body: string,
): Promise<Comment> {
  const response = await write(cookie, entryId, body);
  expect(response.status).toBe(StatusCodes.CREATED);
  return (await response.json()) as Comment;
}

/** A Task on Sky Towers, and Members who may see it, may not, or are elsewhere. */
async function site() {
  const company = await ownerWithCompany();
  const { workspaceId, userId } = company;
  const [sky, palm] = await Promise.all([
    addProject(workspaceId, userId, "Sky Towers"),
    addProject(workspaceId, userId, "Palm Grove"),
  ]);
  await audited(company, {
    action: "task.created",
    entityType: "task",
    after: { name: "Slab casting", projectId: sky },
  });
  const on = async (permissions: Record<string, Flag[]>, project: string) => {
    const member = await memberWith(company, permissions);
    await assignProjects(member.memberId, [project]);
    return member;
  };
  const entry = (await feed(company.cookie)).find(
    (item) => item.kind === "record" && item.action === "task.created",
  );
  if (entry == null) throw new Error("The Task is not in the Feed");
  return { ...company, sky, palm, on, entryId: entry.id };
}

describe("comments on an entry (ADR CM-0082 §6)", () => {
  it("are one thread on the Feed and on the Project's Activity", async () => {
    const company = await site();
    const engineer = await company.on(SITE, company.sky);
    const [here] = (await projectActivity(engineer.cookie, company.sky)).filter(
      (entry) => entry.kind === "record",
    );
    expect(here?.id).toBe(company.entryId);

    await added(company.cookie, company.entryId, "  When does it start? ");
    // Without the Feed, from the Project's Activity.
    const reply = await added(engineer.cookie, company.entryId, "Tomorrow");
    expect(reply).toMatchObject({ body: "Tomorrow", canDelete: true });

    const told = (await thread(engineer.cookie, company.entryId)).map(
      ({ body, by, canDelete }) => [body, by, canDelete],
    );
    expect(told).toEqual([
      ["When does it start?", "Arun Selva Kumar", false],
      ["Tomorrow", "Member", true],
    ]);
    const shown = (await feed(company.cookie)).find(
      (entry) => entry.id === company.entryId,
    );
    expect(shown?.comments.count).toBe(2);
    expect(shown?.comments.latest.map((one) => one.body)).toEqual([
      "When does it start?",
      "Tomorrow",
    ]);
  });

  it("come with their entry three at a time, the newest", async () => {
    const company = await site();
    for (const body of ["1", "2", "3", "4"])
      await added(company.cookie, company.entryId, body);
    const entry = (await feed(company.cookie)).find(
      (item) => item.id === company.entryId,
    );
    expect(entry?.comments).toMatchObject({
      count: 4,
      latest: [{ body: "2" }, { body: "3" }, { body: "4" }],
    });
  });

  it("are not there for whoever may not see the entry", async () => {
    const company = await site();
    const comment = await added(company.cookie, company.entryId, "Private");
    const [elsewhere, noTasks, other] = await Promise.all([
      company.on(SITE_FEED, company.palm),
      company.on(
        { "projects.project": ["read"], "reporting.feed": ["read"] },
        company.sky,
      ),
      ownerWithCompany(),
    ]);
    for (const { cookie } of [elsewhere, noTasks, other]) {
      expect((await read(cookie, company.entryId)).status).toBe(
        StatusCodes.NOT_FOUND,
      );
      expect((await write(cookie, company.entryId, "Hi")).status).toBe(
        StatusCodes.NOT_FOUND,
      );
    }
    expect((await remove(other.cookie, comment.id)).status).toBe(
      StatusCodes.NOT_FOUND,
    );
    expect((await read("", company.entryId)).status).toBe(
      StatusCodes.UNAUTHORIZED,
    );
    expect((await read(company.cookie, "nonsense")).status).toBe(
      StatusCodes.BAD_REQUEST,
    );
  });

  it("need the Feed where the entry is on no Project", async () => {
    const company = await site();
    const signedIn = (await feed(company.cookie)).find(
      (entry) =>
        entry.kind === "record" && entry.action === "team_member.signed_in",
    );
    const permissions: Record<string, Flag[]> = {
      ...SITE,
      "organization.team_members": ["read"],
    };
    const without = await company.on(permissions, company.sky);
    const viewer = await company.on(
      { ...permissions, "reporting.feed": ["read"] },
      company.sky,
    );
    const entryId = signedIn?.id ?? "";
    expect((await write(without.cookie, entryId, "Hi")).status).toBe(
      StatusCodes.NOT_FOUND,
    );
    expect((await write(viewer.cookie, entryId, "Hi")).status).toBe(
      StatusCodes.CREATED,
    );
  });

  it("are deleted by their writer or the Owner", async () => {
    const company = await site();
    const [one, two] = await Promise.all([
      company.on(SITE, company.sky),
      company.on(SITE, company.sky),
    ]);
    const mine = await added(one.cookie, company.entryId, "Mine");
    const theirs = await added(two.cookie, company.entryId, "Theirs");
    expect((await remove(one.cookie, theirs.id)).status).toBe(
      StatusCodes.FORBIDDEN,
    );
    expect((await remove(one.cookie, mine.id)).status).toBe(
      StatusCodes.NO_CONTENT,
    );
    expect((await remove(one.cookie, mine.id)).status).toBe(
      StatusCodes.NOT_FOUND,
    );
    expect((await remove(company.cookie, theirs.id)).status).toBe(
      StatusCodes.NO_CONTENT,
    );
    expect(await thread(company.cookie, company.entryId)).toEqual([]);
  });

  it("refuse no words and too many, and need a live plan", async () => {
    const company = await site();
    for (const body of ["  ", "x".repeat(2001)])
      expect((await write(company.cookie, company.entryId, body)).status).toBe(
        StatusCodes.BAD_REQUEST,
      );
    await added(company.cookie, company.entryId, "Kept");
    await givePlan(company.workspaceId, {
      endsAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
    });
    expect((await write(company.cookie, company.entryId, "Late")).ok).toBe(
      false,
    );
    expect(await thread(company.cookie, company.entryId)).toHaveLength(1);
  });
});
