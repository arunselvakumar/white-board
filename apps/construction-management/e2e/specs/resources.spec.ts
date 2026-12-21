import { expect } from "@playwright/test";

import { createEmployee } from "../api/labour";
import { resourcesPageTest } from "../helpers/resourcesPageTest";
import { AmenitiesPage } from "../pages/AmenitiesPage";
import { EmployeePage } from "../pages/EmployeePage";
import { ProjectActivityPage } from "../pages/ProjectActivityPage";
import { ProjectsPage } from "../pages/ProjectsPage";

resourcesPageTest.describe("Project Teams", () => {
  resourcesPageTest(
    "should let an Employee who signs in see the Project, when the Owner adds them on its Teams",
    async ({ resourcesPage, project, newMember }) => {
      const member = await newMember({ roleName: "Site Engineer" });
      const memberPage = await member.page();
      const memberProjects = new ProjectsPage(memberPage);
      await memberProjects.goto();
      await expect(memberProjects.projectCard(project.name)).toHaveCount(0);

      // Their Projects are their sign-in's (ADR CM-0055 §4, CM-0061 §1).
      await resourcesPage.goto();
      await expect(resourcesPage.section("Employees")).toBeVisible();
      await expect(
        resourcesPage.currentPage.getByRole("region", {
          name: /^Team Members/,
        }),
      ).toHaveCount(0);
      await resourcesPage.addEmployees([member.name]);
      await expect(resourcesPage.section("Employees")).toContainText(
        member.name,
      );

      await memberProjects.goto();
      await expect(memberProjects.projectCard(project.name)).toBeVisible();
    },
  );

  resourcesPageTest(
    "should keep the ticked Amenities, when the Owner saves them",
    async ({ project, page }) => {
      const amenitiesPage = new AmenitiesPage(page, project.id);
      await amenitiesPage.goto();
      await amenitiesPage.option("Club House").check();
      await amenitiesPage.option("Compound Wall").check();
      await amenitiesPage.saveButton.click();
      await expect(amenitiesPage.saveButton).toBeDisabled();

      await page.reload();
      await expect(amenitiesPage.option("Club House")).toBeChecked();
      await expect(amenitiesPage.option("Compound Wall")).toBeChecked();
      await expect(amenitiesPage.option("Gymnasium")).not.toBeChecked();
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
      await resourcesPage.addEmployees([employee.name], "Slab work");
      const employees = resourcesPage.section("Employees");
      await expect(employees).toContainText(employee.name);
      await expect(employees).toContainText("Site Engineer");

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
