import { expect } from "@playwright/test";

import { createEmployee } from "../api/labour";
import { createProject } from "../api/projects";
import { createTask } from "../api/tracking";
import { companyTest } from "../helpers/companyTest";
import { FeedPage } from "../pages/FeedPage";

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
          hasText: `${onFirst.name} added to ${first.name}`,
        }),
      ).toBeVisible();
      await expect(
        feed.entries.filter({
          hasText: `${onSecond.name} added to ${second.name}`,
        }),
      ).toBeVisible();
      await expect(feed.entries.filter({ hasText: onOther.name })).toHaveCount(
        0,
      );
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
        feed.entries.filter({ hasText: `${employee.name} added to` }),
      ).toBeVisible();
      await feed.chooseType("Tasks, issues and inspections");
      await expect(
        feed.entries.filter({ hasText: `${employee.name} added to` }),
      ).toHaveCount(0);
      const added = feed.entries.filter({
        hasText: `Task ${task.name} added · ${project.name}`,
      });
      await expect(added).toBeVisible();
      await added.getByRole("link", { name: task.name }).click();
      await expect(page).toHaveURL(
        new RegExp(`/app/projects/${project.id}/tasks/${task.id}$`),
      );
    },
  );
});
