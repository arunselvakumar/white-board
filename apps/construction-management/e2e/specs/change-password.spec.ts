import { expect } from "@playwright/test";

import { createCompany } from "../api/organization";
import { PASSWORD, unique } from "../api/session";
import { projectsPageTest } from "../helpers/projectsPageTest";
import { ProjectsPage } from "../pages/ProjectsPage";
import { SignInPage } from "../pages/SignInPage";

const NEW_PASSWORD = "my-own-pass-5678";

projectsPageTest.describe("Change Password", () => {
  projectsPageTest(
    "should stay in the same Company and sign every other device out, when an Owner of two Companies changes their password",
    async ({ owner, pageFor, browser, projectsPage, page }) => {
      const otherDevice = await pageFor(owner);
      await otherDevice.goto("/app/projects");
      await expect(otherDevice).toHaveURL("/app/projects");
      // `page` shares this session, so the new Company is its Active Company.
      const company = await createCompany(owner.api, unique("Kaveri Infra"));

      await projectsPage.goto();
      const dialog = await projectsPage.openChangePassword();
      await dialog.change(owner.password, NEW_PASSWORD);
      await expect(dialog.changed).toContainText(
        "Your other devices are signed out.",
      );
      await expect(dialog.doneButton).toBeFocused();
      await dialog.doneButton.click();
      await expect(dialog.changed).toBeHidden();

      await page.reload();
      await expect(page).toHaveURL(projectsPage.url);
      await expect(projectsPage.activeCompanyRow(company.name)).toBeVisible();
      await otherDevice.reload();
      await expect(otherDevice).toHaveURL(/\/sign-in/);

      const context = await browser.newContext({
        storageState: { cookies: [], origins: [] },
      });
      const signInPage = new SignInPage(await context.newPage());
      await signInPage.goto();
      await signInPage.signIn(owner.email, owner.password);
      await expect(signInPage.formAlert).toContainText(/incorrect/i);
      await signInPage.signIn(owner.email, NEW_PASSWORD);
      await expect(signInPage.currentPage).toHaveURL("/choose-company");
      await context.close();
    },
  );

  projectsPageTest(
    "should say what is wrong and keep the old password, when the current password or the confirmation does not match",
    async ({ owner, projectsPage, apiFor }) => {
      await projectsPage.goto();
      const dialog = await projectsPage.openChangePassword();

      await dialog.change(owner.password, NEW_PASSWORD, "something-else-1");
      await expect(dialog.form).toContainText("The two passwords do not match");
      await dialog.change(owner.password, owner.password);
      await expect(dialog.form).toContainText(
        "Choose a password different from the current one",
      );
      await dialog.change("not-the-password", NEW_PASSWORD);
      await expect(dialog.form).toContainText(
        "That is not your current password.",
      );
      await expect(dialog.currentPasswordField).toBeFocused();

      // Throws when the old password no longer signs in.
      await apiFor({ email: owner.email, password: owner.password });
    },
  );

  projectsPageTest(
    "should change the password from the account menu, when a member's Role only opens Projects",
    { tag: ["@mobile"] },
    async ({ newMember }) => {
      const member = await newMember({
        grants: { "projects.project": ["read"] },
      });
      const projectsPage = new ProjectsPage(await member.page());
      await projectsPage.goto();
      // On the phone the account menu is in the sidebar sheet (ADR-0050).
      await projectsPage.openSidebar();
      const dialog = await projectsPage.openChangePassword();
      await dialog.change(PASSWORD, NEW_PASSWORD);
      await expect(dialog.changed).toBeVisible();
      await dialog.doneButton.click();
      await expect(dialog.changed).toBeHidden();
    },
  );
});
