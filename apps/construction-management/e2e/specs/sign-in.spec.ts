import { expect } from "@playwright/test";

import { addMember, roleId } from "../api/organization";
import { newMobile } from "../api/session";
import { signInPageTest } from "../helpers/signInPageTest";
import { ChangePasswordPage } from "../pages/ChangePasswordPage";
import { ProjectsPage } from "../pages/ProjectsPage";

signInPageTest.describe("Sign in", () => {
  signInPageTest(
    "should refuse a wrong password and then sign in, when the Owner signs in by email",
    { tag: ["@pr"] },
    async ({ signInPage, account, page }) => {
      await signInPage.goto();
      await signInPage.signIn(account.email, "not-the-password");
      await expect(signInPage.formAlert).toContainText(/invalid|incorrect/i);
      await expect(page).toHaveURL(/\/sign-in/);

      await signInPage.signIn(account.email, account.password);
      const projectsPage = new ProjectsPage(page);
      await expect(page).toHaveURL(projectsPage.url);
      await expect(
        projectsPage.activeCompanyRow(account.company.name),
      ).toBeVisible();
    },
  );

  signInPageTest(
    "should return to the page that was asked for, when a signed-out visitor opens a deep link and signs in",
    { tag: ["@pr"] },
    async ({ signInPage, account, page }) => {
      await page.goto("/app/settings");
      await expect(page).toHaveURL(/\/sign-in\?redirect_url=%2Fapp%2Fsettings/);

      await signInPage.signIn(account.email, account.password);
      await expect(page).toHaveURL("/app/settings");
    },
  );

  signInPageTest(
    "should ask for a new password first, when a member signs in by mobile with the password the Owner set",
    { tag: ["@pr", "@mobile"] },
    async ({ signInPage, account, page }) => {
      const mobile = newMobile();
      const member = await addMember(account.api, {
        roleId: await roleId(account.api, "Site Engineer"),
        email: null,
        mobile,
      });

      await signInPage.goto();
      await signInPage.signIn(mobile.slice(3), member.temporaryPassword);

      const changePasswordPage = new ChangePasswordPage(page);
      await expect(page).toHaveURL(changePasswordPage.url);
      await expect(changePasswordPage.pageHeading).toBeVisible();
      await changePasswordPage.change(
        member.temporaryPassword,
        "my-own-pass-5678",
      );

      const projectsPage = new ProjectsPage(page);
      await expect(page).toHaveURL(projectsPage.url);
      // On the phone the switcher is in the sidebar sheet (ADR-0050).
      await projectsPage.openSidebar();
      await expect(
        projectsPage.activeCompanyRow(account.company.name),
      ).toBeVisible();
    },
  );

  signInPageTest(
    "should say what is wrong and who resets the password, when a mobile number is mistyped or its password forgotten",
    async ({ signInPage, page }) => {
      await signInPage.goto();
      await signInPage.signIn("987654321", "any-password");
      await expect(signInPage.identifierField).toHaveAccessibleDescription(
        "Enter a valid 10-digit mobile number",
      );

      // A mobile has no reset code to send, so the page says who to ask.
      await signInPage.button("Forgot password?").click();
      await expect(signInPage.status(/Ask your Company admin/)).toBeVisible();

      await signInPage.identifierField.fill("owner@example.com");
      await signInPage.forgotPasswordLink.click();
      await expect(page).toHaveURL(/\/forgot-password$/);
    },
  );

  signInPageTest(
    "should keep a member on Change password, when they try to open the app before choosing their own password",
    async ({ signInPage, account, page }) => {
      const mobile = newMobile();
      const member = await addMember(account.api, {
        roleId: await roleId(account.api, "Site Engineer"),
        email: null,
        mobile,
      });
      await signInPage.goto();
      await signInPage.signIn(mobile.slice(3), member.temporaryPassword);
      const changePasswordPage = new ChangePasswordPage(page);
      await expect(page).toHaveURL(changePasswordPage.url);

      await page.goto("/app/projects");
      await expect(page).toHaveURL(changePasswordPage.url);
    },
  );
});
