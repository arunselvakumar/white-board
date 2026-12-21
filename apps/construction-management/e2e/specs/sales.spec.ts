import { expect } from "@playwright/test";

import { newMobile, unique } from "../api/session";
import { projectTest } from "../helpers/projectTest";
import { InquiryPage } from "../pages/InquiryPage";

projectTest.describe("Sales CRM", () => {
  projectTest(
    "should show the inquiry as Converted, when a quick-added inquiry is followed up and closed as Converted",
    { tag: ["@pr"] },
    async ({ project, page }) => {
      const customer = unique("Lakshmi Narayanan");

      const inquiries = new InquiryPage(page, project.id);
      await inquiries.goto();
      await inquiries.quickAdd({
        name: customer,
        mobile: newMobile().slice(3),
      });
      await inquiries.table.getByRole("link", { name: customer }).click();
      await expect(inquiries.heading(customer)).toBeVisible();

      await inquiries.addFollowUp(
        "Site visit done; liked the east-facing 2BHK.",
      );
      await expect(inquiries.main).toContainText("Site visit done");
      await inquiries.convert(customer);
      await expect(inquiries.main).toContainText("Converted");
      await expect(inquiries.button("Reopen")).toBeVisible();
    },
  );

  projectTest(
    "should reopen a lost inquiry, when the Owner closes it as Lost and reopens it",
    async ({ project, page }) => {
      const customer = unique("Suresh Babu");
      const inquiries = new InquiryPage(page, project.id);
      await inquiries.goto();
      await inquiries.quickAdd({
        name: customer,
        mobile: newMobile().slice(3),
      });
      await inquiries.table.getByRole("link", { name: customer }).click();

      await inquiries.closeAsLost(customer);
      await expect(inquiries.main).toContainText("Lost");
      await inquiries.button("Reopen").click();
      const dialog = page.getByRole("alertdialog", {
        name: `Reopen ${customer}?`,
      });
      await expect(dialog).toContainText("goes back to Open");
      await dialog.getByRole("button", { name: "Reopen" }).click();
      await expect(inquiries.button("Close")).toBeVisible();
    },
  );

  projectTest(
    "should list the new Funnel Stage, when the Owner adds one in Inquiry settings",
    async ({ project, page }) => {
      await page.goto(`/app/projects/${project.id}/inquiries/settings`);
      const list = page.getByRole("list", { name: "Funnel Stages" });
      const stages = list.getByRole("listitem");
      await expect(stages.first()).toBeVisible();
      const before = await stages.count();

      await page.getByRole("button", { name: "Add Funnel Stage" }).click();
      await page
        .getByRole("dialog")
        .getByRole("textbox")
        .first()
        .fill("Loan sanctioned");
      await page
        .getByRole("dialog")
        .getByRole("button", { name: /^(Add|Save)/ })
        .click();
      await expect(stages).toHaveCount(before + 1);
      await expect(list).toContainText("Loan sanctioned");
    },
  );
});
