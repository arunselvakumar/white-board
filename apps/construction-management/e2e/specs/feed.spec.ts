import { expect } from "@playwright/test";

import { createEmployee } from "../api/labour";
import { createProject } from "../api/projects";
import { createTask } from "../api/tracking";
import { companyTest } from "../helpers/companyTest";
import { FeedPage } from "../pages/FeedPage";
import { ProjectActivityPage } from "../pages/ProjectActivityPage";

companyTest.describe("Feed", () => {
  companyTest(
    "should list what happened on both of a member's Projects and on no other, when they open the Feed",
    async ({ owner, newMember }) => {
      const [first, second, other] = await Promise.all([
        createProject(owner.api),
        createProject(owner.api),
        createProject(owner.api),
      ]);
      const member = await newMember({
        roleName: "Site Engineer",
        projectIds: [first.id, second.id],
      });
      const onFirst = await createEmployee(owner.api, { projectId: first.id });
      const onSecond = await createEmployee(owner.api, {
        projectId: second.id,
      });
      const onOther = await createEmployee(owner.api, { projectId: other.id });

      const feed = new FeedPage(await member.page());
      await feed.goto();
      await expect(feed.mainMenu.getByRole("link").first()).toHaveText("Feed");
      await expect(
        feed.entries.filter({
          hasText: `added ${onFirst.name} to ${first.name}`,
        }),
      ).toBeVisible();
      await expect(
        feed.entries.filter({
          hasText: `added ${onSecond.name} to ${second.name}`,
        }),
      ).toBeVisible();
      await expect(
        feed.entries.filter({ hasText: `added ${onOther.name} to` }),
      ).toHaveCount(0);
      await expect(feed.entries.filter({ hasText: other.name })).toHaveCount(0);
    },
  );

  companyTest(
    "should show the Owner a Task as added and open it, when they filter the Feed by Type",
    async ({ owner, page }) => {
      const project = await createProject(owner.api);
      const task = await createTask(owner.api, { projectId: project.id });
      const employee = await createEmployee(owner.api, {
        projectId: project.id,
      });

      const feed = new FeedPage(page);
      await feed.goto();
      await expect(
        feed.entries.filter({ hasText: `added ${employee.name} to` }),
      ).toBeVisible();
      await feed.chooseType("Site work");
      await expect(
        feed.entries.filter({ hasText: `added ${employee.name} to` }),
      ).toHaveCount(0);
      const added = feed.entries.filter({
        hasText: `added Task ${task.name}`,
      });
      await expect(added).toContainText(project.name);
      await added.getByRole("link", { name: task.name }).click();
      await expect(page).toHaveURL(
        new RegExp(`/app/projects/${project.id}/tasks/${task.id}$`),
      );
    },
  );

  companyTest(
    "should show the Owner a comment in the Feed, when a member writes it on the Project's Activity",
    async ({ owner, page, newMember }) => {
      const project = await createProject(owner.api);
      const task = await createTask(owner.api, { projectId: project.id });
      const member = await newMember({
        roleName: "Project Manager",
        projectIds: [project.id],
      });

      const activity = new ProjectActivityPage(await member.page(), project.id);
      await activity.goto();
      const there = activity
        .day("Today")
        .getByRole("listitem")
        .filter({ hasText: `added Task ${task.name}` });
      await activity.comment(there, "The steel arrives on Saturday.");
      await expect(
        there.getByText("The steel arrives on Saturday."),
      ).toBeVisible();

      const feed = new FeedPage(page);
      await feed.goto();
      await expect(
        feed.entries.filter({ hasText: `added Task ${task.name}` }),
      ).toContainText("The steel arrives on Saturday.");
    },
  );

  companyTest(
    "should show the Owner who signed in, and not on a Project's Activity, when a member opens the app",
    async ({ owner, page, newMember }) => {
      const project = await createProject(owner.api);
      const member = await newMember({
        roleName: "Site Engineer",
        projectIds: [project.id],
      });
      await new FeedPage(await member.page()).goto();

      const feed = new FeedPage(page);
      await feed.goto();
      await feed.chooseType("Sign-ins");
      await expect(
        feed.entries.filter({ hasText: "signed in" }).first(),
      ).toBeVisible();

      const activity = new ProjectActivityPage(page, project.id);
      await activity.goto();
      await expect(
        page.getByRole("group", { name: "Type" }).getByRole("button"),
      ).not.toHaveCount(0);
      await expect(page.getByRole("button", { name: "Sign-ins" })).toHaveCount(
        0,
      );
      await expect(activity.day("Today")).not.toContainText("signed in");
    },
  );
});
