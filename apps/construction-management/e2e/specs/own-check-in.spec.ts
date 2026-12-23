import { expect } from "@playwright/test";

import { createProject } from "../api/projects";
import { unique } from "../api/session";
import { checkInPageTest } from "../helpers/checkInPageTest";
import { CheckInBar } from "../pages/CheckInBar";

const CAMERA = {
  geolocation: { latitude: 11.0168, longitude: 76.9558 },
  permissions: ["geolocation", "camera"],
};

checkInPageTest.describe("Your check-in", () => {
  checkInPageTest(
    "should check an Employee in and out from the bar on any page, when their Role has no Attendance permission",
    { tag: ["@mobile"] },
    async ({ newMember, project }) => {
      const member = await newMember({
        grants: { "projects.project": ["read"] },
        projectIds: [project.id],
      });
      const page = await member.page(CAMERA);
      const own = new CheckInBar(page);

      await page.goto("/app/projects");
      await expect(own.bar).toContainText("Not checked in");
      await expect(own.bar).toContainText(project.name);
      await own.button("Check In").click();
      await own.submit("Check In");
      await expect(own.bar).toContainText(/Checked in since \d/);

      // Another page, read afresh: still in, and it offers the other action.
      await page.goto("/app/profile");
      await expect(own.button("Check Out")).toBeVisible();
      await expect(own.button("Check In")).toHaveCount(0);
      await own.button("Check Out").click();
      await own.submit("Check Out");
      await expect(own.bar).toContainText(/Checked out at \d/);
      await expect(own.button("Check In")).toBeVisible();
    },
  );

  checkInPageTest(
    "should ask which Project, when the Employee is on several",
    async ({ owner, newMember, project }) => {
      const other = await createProject(owner.api, { name: unique("Villa") });
      const member = await newMember({
        grants: { "projects.project": ["read"] },
        projectIds: [project.id, other.id],
      });
      const page = await member.page(CAMERA);
      const own = new CheckInBar(page);

      await page.goto("/app/projects");
      await own.button("Check In").click();
      await page.getByRole("menuitem", { name: other.name }).click();
      await own.submit("Check In");
      await expect(own.bar).toContainText(other.name);
      await expect(own.button("Check Out")).toBeVisible();
    },
  );

  checkInPageTest(
    "should stay at the top without covering the page, when the page scrolls",
    async ({ page }) => {
      const own = new CheckInBar(page);
      await page.setViewportSize({ width: 1280, height: 400 });
      await page.goto("/app/profile");
      await expect(own.bar).toBeVisible();
      const main = await page.getByRole("main").boundingBox();
      const before = await own.bar.boundingBox();
      expect((before?.y ?? 0) + (before?.height ?? 0)).toBeLessThanOrEqual(
        main?.y ?? 0,
      );
      await page.mouse.move(800, 300);
      await page.mouse.wheel(0, 300);
      await expect
        .poll(async () => (await page.getByRole("main").boundingBox())?.y)
        .toBeLessThan(main?.y ?? 0);
      expect((await own.bar.boundingBox())?.y).toBe(0);
    },
  );
});
