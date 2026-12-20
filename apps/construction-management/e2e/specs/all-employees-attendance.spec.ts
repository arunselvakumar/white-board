import { expect } from "@playwright/test";

import { createEmployee, todayInIndia } from "../api/labour";
import { createProject } from "../api/projects";
import { projectTest } from "../helpers/projectTest";
import { AllEmployeesAttendancePage } from "../pages/AllEmployeesAttendancePage";
import { MyAttendancePage } from "../pages/MyAttendancePage";

projectTest.describe("All Employees attendance", () => {
  projectTest(
    "should save everyone's day at once, when the Owner marks an Employee on a Project and one on none",
    { tag: ["@pr", "@mobile"] },
    async ({ owner, project, page }) => {
      const onProject = await createEmployee(owner.api, {
        projectId: project.id,
        joiningDate: todayInIndia(-10),
      });
      const onNone = await createEmployee(owner.api, {
        projectId: null,
        joiningDate: todayInIndia(-10),
      });

      // The tab is where the Owner looks for it: beside My Attendance.
      const myAttendance = new MyAttendancePage(page);
      await myAttendance.goto();
      await page.getByRole("link", { name: "All Employees" }).click();

      const attendance = new AllEmployeesAttendancePage(page);
      await attendance.openMarkMany();
      await expect(attendance.row(onProject.name)).toContainText(project.name);
      await expect(attendance.row(onNone.name)).toContainText("No Project");
      await attendance.statusButton(onProject.name, "Present").click();
      await attendance.statusButton(onNone.name, "Absent").click();
      await attendance.saveButton.click();
      await expect(attendance.main.getByText("Saved 2 days.")).toBeVisible();

      await attendance.filter("Absent").click();
      await expect(attendance.row(onNone.name)).toBeVisible();
      await expect(attendance.row(onProject.name)).toHaveCount(0);
    },
  );

  projectTest(
    "should leave an Employee on two Projects to be marked by hand, when the Owner marks all present",
    async ({ owner, project, page }) => {
      const second = await createProject(owner.api);
      const both = await createEmployee(owner.api, {
        projectId: project.id,
        alsoOn: [second.id],
      });
      const one = await createEmployee(owner.api, { projectId: project.id });

      const attendance = new AllEmployeesAttendancePage(page);
      await attendance.goto();
      await attendance.openMarkMany();
      await attendance.button("Mark all present").click();
      await expect(
        attendance.form.getByText(/1 Employee is at more than one place/),
      ).toBeVisible();
      await expect(
        attendance.statusButton(one.name, "Present"),
      ).toHaveAttribute("aria-pressed", "true");
      await expect(
        attendance.statusButton(`${both.name}, ${project.name}`, "Present"),
      ).toHaveAttribute("aria-pressed", "false");
    },
  );
});
