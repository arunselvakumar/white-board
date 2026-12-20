import { expect } from "@playwright/test";

import { createEmployee } from "../api/labour";
import { checkInPageTest } from "../helpers/checkInPageTest";
import { AllEmployeesAttendancePage } from "../pages/AllEmployeesAttendancePage";

checkInPageTest.describe("Attendance list", () => {
  checkInPageTest(
    "should check an Employee on no Project in and out with a photo, when the Owner chooses their row",
    { tag: ["@pr", "@mobile"] },
    async ({ owner, checkInPage, page }) => {
      const employee = await createEmployee(owner.api, { projectId: null });
      const attendance = new AllEmployeesAttendancePage(page);
      await attendance.goto();
      await expect(attendance.listRow(employee.name)).toContainText(
        "Not marked",
      );

      const day = await attendance.open(employee.name);
      await day.getByRole("button", { name: "Check In with a photo" }).click();
      await checkInPage.cameraLive("Check In");
      await attendance.clickAndWaitFor(
        checkInPage.submitButton("Check In"),
        "/attendance/check-ins",
      );
      await expect(page.getByText(/^Checked in at /)).toBeVisible();
      await attendance.button("Done, back to the list").click();

      // Back on the list: Present, with the time and where it was taken.
      const row = attendance.listRow(employee.name);
      await expect(row).toContainText("Present");
      await expect(row).toContainText("11.0168, 76.9558");

      // Their day has the entry and offers the other action; a Void undoes it.
      await attendance.open(employee.name);
      await expect(
        day.getByRole("button", { name: "Check Out with a photo" }),
      ).toBeVisible();
      await day.getByRole("button", { name: /^Void Check In/ }).click();
      const voiding = page.getByRole("dialog", { name: "Void this entry" });
      await voiding.getByLabel("Reason").fill("Wrong person");
      await attendance.clickAndWaitFor(
        voiding.getByRole("button", { name: "Void entry" }),
        "/void",
      );
      await expect(voiding).toHaveCount(0);
      await expect(day).toContainText("Wrong person");
      await page.keyboard.press("Escape");
      await expect(day).toHaveCount(0);
      await expect(row).toContainText("Not marked");
    },
  );

  checkInPageTest(
    "should save the typed times, when the Owner takes attendance by hand",
    { tag: ["@pr"] },
    async ({ owner, project, page }) => {
      const employee = await createEmployee(owner.api, {
        projectId: project.id,
      });
      const other = await createEmployee(owner.api, { projectId: null });
      const attendance = new AllEmployeesAttendancePage(page);
      await attendance.goto();

      // The whole row opens the day, not only its button.
      await attendance.listRow(employee.name).getByText("Not marked").click();
      const day = page.getByRole("dialog", { name: employee.name });
      await day
        .getByRole("button", { name: `${employee.name} Present`, exact: true })
        .click();
      await day.getByLabel(`${employee.name} check-in`).fill("08:24");
      await day.getByLabel(`${employee.name} check-out`).fill("18:57");
      await attendance.clickAndWaitFor(
        day.getByRole("button", { name: "Save" }),
        "/company/mark",
      );
      await expect(day).toHaveCount(0);
      await expect(
        page.getByText(`Saved ${employee.name}'s attendance.`),
      ).toBeVisible();
      const row = attendance.listRow(employee.name);
      for (const text of ["8:24 am", "6:57 pm", "10h 33m", "By hand"])
        await expect(row).toContainText(text);

      // A longer period lists only the days that are marked.
      await attendance.period("This Year").click();
      await expect(attendance.listRow(other.name)).toHaveCount(0);
      await expect(row).toBeVisible();

      await attendance.searchBox.fill("nobody by this name");
      await expect(
        page.getByText("Nobody matches these filters"),
      ).toBeVisible();
    },
  );
});
