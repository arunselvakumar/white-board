import { expect } from "@playwright/test";

import { createEmployee } from "../api/labour";
import { createRole } from "../api/organization";
import { resourcesPageTest } from "../helpers/resourcesPageTest";
import { EmployeePage } from "../pages/EmployeePage";
import { ProjectActivityPage } from "../pages/ProjectActivityPage";
import { ProjectsPage } from "../pages/ProjectsPage";

resourcesPageTest.describe("Project Teams", () => {
  resourcesPageTest(
    "should let a Site Engineer who signs in see the Project, when the Owner adds them on the Site Engineer tab",
    async ({ resourcesPage, project, newMember }) => {
      const member = await newMember({ roleName: "Site Engineer" });
      const memberPage = await member.page();
      const memberProjects = new ProjectsPage(memberPage);
      await memberProjects.goto();
      await expect(memberProjects.projectCard(project.name)).toHaveCount(0);

      // Their Projects are their sign-in's (ADR CM-0055 §4, CM-0062 §1).
      await resourcesPage.goto();
      await resourcesPage.addEmployees(
        [member.name],
        undefined,
        "Site Engineer",
      );
      await expect(resourcesPage.section("Site Engineer")).toContainText(
        member.name,
      );
      await resourcesPage.roleTab("Labour").click();
      await expect(resourcesPage.section("Labour")).toContainText(
        "No Labour on this Project",
      );

      await memberProjects.goto();
      await expect(memberProjects.projectCard(project.name)).toBeVisible();
    },
  );

  resourcesPageTest(
    "should give a Role the Company added under Project and Execution its own tab, when the Owner opens Teams",
    { tag: ["@mobile"] },
    async ({ resourcesPage, owner, page }) => {
      const role = await createRole(
        owner.api,
        {},
        "Safety Engineer",
        "Project and Execution",
      );
      const [safety, labour] = await Promise.all([
        createEmployee(owner.api, { projectId: null, role: role.name }),
        createEmployee(owner.api, { projectId: null }),
      ]);

      await resourcesPage.goto();
      // Empty Roles have a tab too; Other has none until someone is under it.
      await expect(resourcesPage.roleTab("Safety Engineer")).toContainText("0");
      await expect(resourcesPage.roleTab("Other")).toHaveCount(0);
      await resourcesPage.roleTab("Safety Engineer").click();
      await resourcesPage.button("Add Safety Engineer").click();
      await expect(
        resourcesPage.dialog.getByRole("checkbox", {
          name: new RegExp(safety.name),
        }),
      ).toBeVisible();
      await expect(
        resourcesPage.dialog.getByRole("checkbox", {
          name: new RegExp(labour.name),
        }),
      ).toHaveCount(0);
      await resourcesPage.dialog
        .getByRole("button", { name: "Cancel" })
        .click();

      await resourcesPage.addEmployees([safety.name], undefined, role.name);
      await expect(resourcesPage.roleTab("Safety Engineer")).toContainText("1");
      await expect(page).toHaveURL(new RegExp(`[?&]role=${role.id}`));

      // The address keeps the tab.
      await page.reload();
      await expect(resourcesPage.section("Safety Engineer")).toContainText(
        safety.name,
      );
      await expect(resourcesPage.roleTab("Safety Engineer")).toBeInViewport({
        ratio: 1,
      });
      await resourcesPage.tab("Vendors").click();
      await expect(resourcesPage.section("Vendors")).toBeVisible();
      await expect(page).toHaveURL(/[?&]tab=vendors/);
    },
  );

  resourcesPageTest(
    "should show an Employee with their Role in both Activity feeds, when the Owner adds them on the Project's Teams",
    { tag: ["@pr"] },
    async ({ resourcesPage, project, owner, page }) => {
      const employee = await createEmployee(owner.api, {
        projectId: null,
        role: "Site Engineer",
      });

      await resourcesPage.goto();
      await resourcesPage.addEmployees(
        [employee.name],
        "Slab work",
        "Site Engineer",
      );
      await resourcesPage.roleTab("All").click();
      const everyone = resourcesPage.section("Employees");
      await expect(everyone).toContainText(employee.name);
      await expect(everyone).toContainText("Site Engineer");

      const projectActivity = new ProjectActivityPage(page, project.id);
      await projectActivity.goto();
      const today = projectActivity.day("Today");
      await expect(today).toContainText(`${employee.name} added`);
      await expect(today).toContainText("Slab work");

      const employeePage = new EmployeePage(page, employee.id);
      await employeePage.goto();
      await employeePage.tab("Activity").click();
      await expect(page).toHaveURL(/[?&]tab=activity/);
      await expect(employeePage.day("Today")).toContainText(
        `Added to ${project.name}`,
      );
    },
  );
});
