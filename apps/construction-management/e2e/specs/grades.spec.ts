import { expect } from "@playwright/test";

import { createEmployee } from "../api/labour";
import { employeesPageTest } from "../helpers/employeesPageTest";
import { EmployeePage } from "../pages/EmployeePage";
import { GradesPage } from "../pages/GradesPage";

employeesPageTest.describe("Grades", () => {
  employeesPageTest(
    "should show an Employee's Grade and Level and keep them from being deleted, when the Owner starts with the standard grades",
    async ({ employeesPage, owner, project, page }) => {
      const employee = await createEmployee(owner.api, {
        projectId: project.id,
      });
      const gradesPage = new GradesPage(page);
      await gradesPage.goto();
      await gradesPage.addStandardButton.click();
      await expect(gradesPage.grades).toHaveCount(8);
      await expect(gradesPage.levelsOf("G7")).toHaveCount(4);

      await gradesPage.rowAction("G7 · Skilled worker", "Edit");
      await gradesPage.field("Description").fill("Skilled trades");
      await gradesPage.button("Add Level").click();
      await expect(gradesPage.field("Level 5 name")).toHaveValue("L5");
      await gradesPage.button("Save").click();
      await expect(gradesPage.dialog).toHaveCount(0);
      await expect(gradesPage.grade("G7 · Skilled trades")).toBeVisible();
      await expect(gradesPage.levelsOf("G7")).toHaveCount(5);

      const employeePage = new EmployeePage(page, employee.id);
      await employeePage.goto();
      const level = page.getByRole("combobox", { name: "Level" });
      await expect(level).toBeDisabled();
      await employeePage.choose("Grade", "G7 · Skilled trades");
      await employeePage.choose("Level", /^L2/);
      await employeePage.clickAndWaitFor(
        employeePage.button("Save"),
        `/employees/${employee.id}/update`,
      );

      await employeesPage.goto();
      await expect(employeesPage.row(employee.name)).toContainText("G7-L2");
      await employeesPage.choose("Grade", "G8");
      await expect(employeesPage.main).toContainText("No Employees match");
      await employeesPage.choose("Grade", "G7");
      await expect(employeesPage.row(employee.name)).toBeVisible();

      await gradesPage.goto();
      await expect(gradesPage.grade("G7")).toContainText("1 Employee");
      await gradesPage.rowAction("G7 · Skilled trades", "Delete");
      await gradesPage.alertDialog
        .getByRole("button", { name: "Delete" })
        .click();
      await expect(gradesPage.alertDialog).toContainText(
        "An Employee is on this Grade",
      );
      await gradesPage.alertDialog
        .getByRole("button", { name: "Cancel" })
        .click();

      // Both are optional: None takes them off again.
      await employeePage.goto();
      await employeePage.choose("Grade", "None");
      await expect(level).toBeDisabled();
      await employeePage.clickAndWaitFor(
        employeePage.button("Save"),
        `/employees/${employee.id}/update`,
      );
      await employeesPage.goto();
      await expect(employeesPage.row(employee.name)).not.toContainText("G7");
      await gradesPage.goto();
      await gradesPage.rowAction("G7 · Skilled trades", "Delete");
      await gradesPage.alertDialog
        .getByRole("button", { name: "Delete" })
        .click();
      await expect(gradesPage.grades).toHaveCount(7);
    },
  );
});
