import { describe, expect, it } from "vitest";

import { GET as getFeed } from "@/app/api/construction/reporting/feed/route";
import { newId } from "@/src/shared-kernel/ids";
import {
  addProject,
  jsonRequest,
  memberWith,
  ownerWithCompany,
} from "@/test/companies";
import { assignProjects, audited } from "@/test/feed";
import { TEST_ORIGIN } from "@/test/sessions";

import type { ListConstructionProjectsProjectActivityResponseModel } from "./activity-models";
import { GET as getActivity } from "./route";

const API = `${TEST_ORIGIN}/api/construction`;
type Entries = ListConstructionProjectsProjectActivityResponseModel["items"];

async function activity(
  cookie: string,
  id: string,
  query = "",
): Promise<Entries> {
  const response = await getActivity(
    jsonRequest(`${API}/projects/projects/${id}/activity${query}`, cookie),
    { params: Promise.resolve({ id }) },
  );
  if (!response.ok) throw new Error(await response.text());
  return ((await response.json()) as { items: Entries }).items;
}

const actions = (entries: Entries) =>
  entries.flatMap((entry) => (entry.kind === "record" ? [entry.action] : []));

/** Changes to Sky Towers' records, to another Project's and to the Company's. */
async function site() {
  const company = await ownerWithCompany();
  const { workspaceId, userId } = company;
  const [sky, palm] = await Promise.all([
    addProject(workspaceId, userId, "Sky Towers"),
    addProject(workspaceId, userId, "Palm Grove"),
  ]);
  const change = (action: string, projectId?: string, entityId?: string) =>
    audited(company, {
      action,
      entityType: action.split(".")[0] ?? "",
      entityId,
      after: { name: "X", ...(projectId == null ? {} : { projectId }) },
    });
  await change("project.updated", undefined, sky);
  await change("task.created", sky);
  await change("purchase_order.approved", sky);
  await change("task.deleted", palm);
  for (const action of [
    "supplier.created",
    "team_member.signed_in",
    "team_member.role_changed",
    "team_member.password_reset",
    "hrms_settings.updated",
  ])
    await change(action);
  // Written with a Project, though it is the Company's own record.
  await change("employee.updated", sky);
  return { ...company, sky, palm };
}

describe("changes to records on a Project's Activity (ADR CM-0082 §2)", () => {
  it("are the Feed's about this Project, and nothing about the Company or people's accounts", async () => {
    const company = await site();
    const here = await activity(company.cookie, company.sky);
    expect(actions(here)).toEqual([
      "purchase_order.approved",
      "task.created",
      "project.updated",
    ]);

    const feed = await getFeed(
      jsonRequest(
        `${API}/reporting/feed?projectId=${company.sky}&type=site_work`,
        company.cookie,
      ),
    );
    const { items } = (await feed.json()) as { items: Entries };
    expect(
      await activity(company.cookie, company.sky, "?type=site_work"),
    ).toEqual(items);
  });

  it("are the ones the viewer may view", async () => {
    const company = await site();
    const member = await memberWith(company, {
      "projects.project": ["read"],
      "tracking.tasks": ["read", "view_all"],
    });
    await assignProjects(member.memberId, [company.sky]);
    expect(actions(await activity(member.cookie, company.sky))).toEqual([
      "task.created",
      "project.updated",
    ]);
  });

  it("follow the Type, and Who leaves them out", async () => {
    const company = await site();
    const told = async (query: string) =>
      actions(await activity(company.cookie, company.sky, query));
    expect(await told("?type=materials")).toEqual(["purchase_order.approved"]);
    expect(await told("?type=check_ins")).toEqual([]);
    expect(await told("?who=vendors")).toEqual([]);
    const refused = await getActivity(
      jsonRequest(
        `${API}/projects/projects/${company.sky}/activity?type=sign_ins`,
        company.cookie,
      ),
      { params: Promise.resolve({ id: company.sky }) },
    );
    expect(refused.status).toBe(400);
  });

  it("mark Attendance for the Project it was marked on", async () => {
    const company = await site();
    for (const projectId of [company.sky, company.palm])
      await audited(company, {
        action: "labour_attendance.marked",
        entityType: "labour_attendance",
        entityId: newId(),
        after: { projectId, date: "2026-12-24" },
      });
    expect(
      actions(await activity(company.cookie, company.sky, "?type=people")),
    ).toEqual(["labour_attendance.marked"]);
  });
});
