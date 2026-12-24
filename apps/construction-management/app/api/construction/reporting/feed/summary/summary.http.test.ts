import { StatusCodes } from "http-status-codes";
import { describe, expect, it } from "vitest";

import { GET as getProjectSummary } from "@/app/api/construction/projects/projects/[id]/activity/summary/route";
import { createCheckInHandlers } from "@/src/labour/infrastructure/check-in-factory";
import type { Flag } from "@/src/shared-kernel/access";
import { todayIn } from "@/src/shared-kernel/calendar-date";
import {
  addProject,
  jsonRequest,
  memberWith,
  ownerWithCompany,
} from "@/test/companies";
import { seedEmployee } from "@/test/employees";
import { assignProjects, audited } from "@/test/feed";
import { pngBytes } from "@/test/files";
import { TEST_ORIGIN } from "@/test/sessions";

import { GET as getSummary } from "./route";
import type { ConstructionReportingFeedSummaryResponseModel } from "./summary-models";

const API = `${TEST_ORIGIN}/api/construction`;
type Summary = ConstructionReportingFeedSummaryResponseModel;

const feedSummary = (cookie: string) =>
  getSummary(jsonRequest(`${API}/reporting/feed/summary`, cookie));

const projectSummary = (cookie: string, id: string) =>
  getProjectSummary(
    jsonRequest(`${API}/projects/projects/${id}/activity/summary`, cookie),
    { params: Promise.resolve({ id }) },
  );

async function told(response: Promise<Response>): Promise<Summary> {
  const answer = await response;
  expect(answer.status).toBe(StatusCodes.OK);
  return (await answer.json()) as Summary;
}

/** Sky Towers with Kumar checked in, and one Task on each of two Projects. */
async function today() {
  const company = await ownerWithCompany();
  const { workspaceId, userId } = company;
  const [sky, palm] = await Promise.all([
    addProject(workspaceId, userId, "Sky Towers"),
    addProject(workspaceId, userId, "Palm Grove"),
  ]);
  const kumar = await seedEmployee({
    workspaceId,
    name: "Kumar",
    joiningDate: todayIn("Asia/Kolkata"),
    weeklyHolidays: [],
    projectIds: [sky],
    by: userId,
  });
  const task = (projectId: string) =>
    audited(company, {
      action: "task.updated",
      entityType: "task",
      after: { name: "Slab", projectId },
    });
  const before = await told(feedSummary(company.cookie));
  const checkIns = createCheckInHandlers();
  for (const action of ["check_in", "check_out"] as const)
    await checkIns.record({
      workspaceId,
      userId,
      projectId: sky,
      kind: "employee",
      personId: kumar,
      action,
      photo: Buffer.from(pngBytes(2048)).toString("base64"),
      location: null,
    });
  await task(sky);
  await task(palm);
  return { ...company, sky, palm, before };
}

describe("today beside the Feed (ADR CM-0082 §7)", () => {
  it("counts people once, and changes without sign-ins or check-ins", async () => {
    const company = await today();
    const summary = await told(feedSummary(company.cookie));
    expect(summary.signedIn).toMatchObject({
      count: 1,
      people: [{ name: "Arun Selva Kumar" }],
    });
    expect(summary.checkedIn).toMatchObject({
      count: 1,
      people: [{ person: { name: "Kumar" } }],
    });
    expect(summary.changes - company.before.changes).toBe(2);
    expect(summary.comments).toBe(0);
  });

  it("leaves out what the viewer may not see", async () => {
    const company = await today();
    const permissions: Record<string, Flag[]> = {
      "reporting.feed": ["read"],
      "projects.project": ["read"],
      "tracking.tasks": ["read", "view_all"],
    };
    const member = await memberWith(company, permissions);
    await assignProjects(member.memberId, [company.sky]);
    const summary = await told(feedSummary(member.cookie));
    expect(summary).toMatchObject({ signedIn: null, checkedIn: null });
    // The Task on their Project, and Kumar added to it.
    expect(summary.changes).toBe(2);

    const without = await memberWith(company, { "projects.project": ["read"] });
    expect((await feedSummary(without.cookie)).status).toBe(
      StatusCodes.FORBIDDEN,
    );
  });

  it("is one Project's on its Activity, and never has sign-ins", async () => {
    const company = await today();
    const summary = await told(projectSummary(company.cookie, company.palm));
    expect(summary).toMatchObject({
      signedIn: null,
      checkedIn: { count: 0, people: [] },
      changes: 1,
    });
    const member = await memberWith(company, { "projects.project": ["read"] });
    await assignProjects(member.memberId, [company.sky]);
    expect((await projectSummary(member.cookie, company.palm)).status).toBe(
      StatusCodes.NOT_FOUND,
    );
  });
});
