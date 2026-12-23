import ExcelJS from "exceljs";
import { expect } from "@playwright/test";

import { createEmployee, todayInIndia } from "../api/labour";
import { createProject } from "../api/projects";
import { unique } from "../api/session";
import { FIXTURES } from "../fixtures";
import { employeesPageTest } from "../helpers/employeesPageTest";
import { AddEmployeePage } from "../pages/AddEmployeePage";
import { EmployeeAttendancePage } from "../pages/EmployeeAttendancePage";
import { EmployeePage } from "../pages/EmployeePage";
import { EmployeesPage } from "../pages/EmployeesPage";

employeesPageTest.describe("Employee records", () => {
  employeesPageTest(
    "should open the photo large, when the Owner clicks it on the Employee's page",
    async ({ owner, page, project }) => {
      const employee = await createEmployee(owner.api, {
        projectId: project.id,
      });
      const employeePage = new EmployeePage(page, employee.id);
      await employeePage.goto();
      await expect(employeePage.button("Upload photo")).toBeVisible();
      await expect(employeePage.openPhotoButton).toHaveCount(0);

      await employeePage.upload("Choose photo file", FIXTURES.logo);
      await expect(employeePage.openPhotoButton).toHaveCSS("cursor", "pointer");
      await employeePage.openPhotoButton.click();
      await expect(
        employeePage.dialog.getByRole("heading", { name: employee.name }),
      ).toBeVisible();
      const photo = employeePage.dialog.getByRole("img");
      await expect(photo).toBeVisible();
      await expect(photo).not.toHaveJSProperty("naturalWidth", 0);

      await page.keyboard.press("Escape");
      await expect(employeePage.dialog).toHaveCount(0);
    },
  );

  employeesPageTest(
    "should move the Employee and keep the history, when the Owner transfers them to another Project",
    async ({ employeesPage, owner, project }) => {
      const other = await createProject(owner.api, {
        name: unique("Kaveri Nagar"),
      });
      const employee = await createEmployee(owner.api, {
        projectId: project.id,
      });

      await employeesPage.goto();
      await employeesPage.rowAction(employee.name, "Transfer");
      await employeesPage.choose("To Project", other.name);
      await employeesPage.dialog
        .getByLabel("Transfer date")
        .fill(todayInIndia());
      await employeesPage.dialog
        .getByRole("button", { name: "Transfer" })
        .click();
      await expect(employeesPage.dialog).toHaveCount(0);
      await expect(employeesPage.row(employee.name)).toContainText(other.name);

      await employeesPage.rowAction(employee.name, "Transfer history");
      await expect(employeesPage.dialog).toContainText(project.name);
      await expect(employeesPage.dialog).toContainText(other.name);
    },
  );

  employeesPageTest(
    "should total the experience and keep it on Edit, when the Owner adds an Employee with previous companies",
    async ({ employeesPage, page }) => {
      const name = unique("Karthik M");
      const form = new AddEmployeePage(page);
      await form.goto();
      await form.fill({
        name,
        wagePerDay: "900",
        joiningDate: todayInIndia(-1),
      });
      await form.addExperienceButton.click();
      await form.fillExperience(1, {
        company: "Sri Balaji Constructions",
        from: "2018-01-01",
        to: "2020-12-31",
      });
      await form.addExperienceButton.click();
      await form.fillExperience(2, {
        company: "KCP Infra",
        from: "2021-02-01",
        to: "2021-01-01",
      });
      await form.saveButton.click();
      await expect(form.experience(2)).toContainText(
        "The end date must be on or after the start date",
      );
      await form.experience(2).getByLabel("End date").fill("2022-03-31");
      await expect(form.main).toContainText(
        "Total experience: 4 years 2 months before joining",
      );
      await form.saveButton.click();

      await expect(employeesPage.row(name)).toBeVisible();
      await employeesPage.row(name).getByRole("link", { name }).click();
      // Latest first.
      await expect(
        form.experience(1).getByRole("textbox", { name: "Company name" }),
      ).toHaveValue("KCP Infra");
      await form.button("Remove Experience 1").click();
      await expect(form.experience(2)).toHaveCount(0);
      await expect(form.main).toContainText(
        "Total experience: 3 years before joining",
      );
      await form.saveButton.click();

      await employeesPage.row(name).getByRole("link", { name }).click();
      await expect(form.experience(1)).toContainText("3 years");
      await expect(form.experience(2)).toHaveCount(0);
    },
  );

  employeesPageTest(
    "should add every row on its Role, when the Owner imports Employees from the filled-in sample sheet",
    async ({ employeesPage, project, page }) => {
      const names = [unique("Murugan S"), unique("Selvi R")];

      await employeesPage.goto();
      await employeesPage.importButton.click();
      const download = page.waitForEvent("download");
      await employeesPage.dialog
        .getByRole("link", { name: "Download sample sheet" })
        .click();
      const sample = await (await download).path();

      const book = new ExcelJS.Workbook();
      await book.xlsx.readFile(sample);
      const sheet = book.worksheets[0];
      if (sheet == null) throw new Error("The sample has no sheet");
      const headers = (sheet.getRow(1).values as unknown[]).map(String);
      const column = (header: string) => headers.indexOf(header);
      for (const [index, name] of names.entries()) {
        const row = sheet.getRow(index + 2);
        row.values = [];
        row.getCell(column("Employee Name*")).value = name;
        // Both are under Project and Execution (ADR CM-0065, CM-0067).
        row.getCell(column("Department")).value = "Project and Execution";
        row.getCell(column("Role")).value =
          index === 0 ? "Labour" : "Site Engineer";
        row.getCell(column("Joining Date*")).value = todayInIndia(-5);
        row.getCell(column("Wage Type*")).value = "Daily";
        row.getCell(column("Wage per Day (₹)")).value = 750;
        row.getCell(column("Overtime Wage per Hour (₹)*")).value = 90;
        row.getCell(column("Projects")).value = project.name;
        row.commit();
      }
      const filled = Buffer.from(await book.xlsx.writeBuffer());

      await employeesPage.dialog.getByLabel("Choose Excel file").setInputFiles({
        name: "employees.xlsx",
        mimeType:
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        buffer: filled,
      });
      await expect(
        employeesPage.dialog.getByRole("table", { name: "Import preview" }),
      ).toContainText(names[0] ?? "");
      await employeesPage.dialog
        .getByRole("button", { name: "Import 2 Employees" })
        .click();
      await expect(employeesPage.status("Imported 2 Employees.")).toBeVisible();
      await employeesPage.dialog.getByRole("button", { name: "Done" }).click();

      for (const name of names)
        await expect(employeesPage.row(name)).toContainText("₹750.00 / day");
      await expect(employeesPage.row(names[1] ?? "")).toContainText(
        "Site Engineer",
      );
    },
  );

  employeesPageTest(
    "should stop the experience on the leaving date, when the Owner deactivates an Employee",
    async ({ employeesPage, page }) => {
      const name = unique("Murali K");
      const form = new AddEmployeePage(page);
      await form.goto();
      await form.fill({
        name,
        wagePerDay: "900",
        joiningDate: "2020-01-01",
      });
      await form.field("Experience before joining (years)").fill("6");
      await expect(form.main).toContainText(/6 years before joining, .+ here/);
      await form.saveButton.click();
      await expect(employeesPage.row(name)).toBeVisible();

      await employeesPage.rowAction(name, "Deactivate");
      const confirm = page.getByRole("alertdialog", {
        name: `Deactivate ${name}?`,
      });
      const leavingDate = confirm.getByLabel("Leaving date");
      await expect(leavingDate).toHaveValue(todayInIndia());
      await leavingDate.fill("");
      await confirm.getByRole("button", { name: "Deactivate" }).click();
      await expect(leavingDate).toHaveAccessibleDescription(
        "Their last day with you. Enter the leaving date.",
      );
      await leavingDate.fill("2019-12-31");
      await confirm.getByRole("button", { name: "Deactivate" }).click();
      await expect(leavingDate).toHaveAccessibleDescription(
        "Their last day with you. The leaving date must be on or after the joining date.",
      );
      await leavingDate.fill("2022-12-31");
      await confirm.getByRole("button", { name: "Deactivate" }).click();
      await expect(employeesPage.row(name)).toContainText("Left 31 Dec 2022");

      await employeesPage.row(name).getByRole("link", { name }).click();
      await expect(form.main).toContainText(
        "Total experience: 9 years (6 years before joining, 3 years here)",
      );
      await form.field("Leaving date").fill("2023-12-31");
      await expect(form.main).toContainText("Total experience: 10 years");
      await form.saveButton.click();
      await expect(employeesPage.row(name)).toContainText("Left 31 Dec 2023");
    },
  );

  employeesPageTest(
    "should leave an inactive Employee off the attendance sheet, when the Owner deactivates them",
    async ({ owner, project, page }) => {
      const employee = await createEmployee(owner.api, {
        projectId: project.id,
      });
      const attendance = new EmployeeAttendancePage(page, project.id);
      await attendance.goto();
      await expect(
        attendance.statusButton(employee.name, "Present"),
      ).toBeVisible();

      const employees = new EmployeesPage(page);
      await employees.goto();
      await employees.rowAction(employee.name, "Deactivate");
      await page
        .getByRole("alertdialog", { name: `Deactivate ${employee.name}?` })
        .getByRole("button", { name: "Deactivate" })
        .click();
      await expect(employees.row(employee.name)).toContainText("Inactive");

      await attendance.goto();
      await expect(
        attendance.statusButton(employee.name, "Present"),
      ).toHaveCount(0);
    },
  );
});
