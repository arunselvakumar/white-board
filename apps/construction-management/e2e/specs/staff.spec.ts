import { expect } from "@playwright/test";

import { todayInIndia } from "../api/dates";
import { emailCodeFor, emailLinkFor } from "../api/mailpit";
import { addMember, inviteMember, roleId } from "../api/organization";
import { createProject } from "../api/projects";
import {
  PASSWORD,
  newApiSession,
  newEmail,
  newMobile,
  signInByMobile,
  signUpByEmail,
  unique,
} from "../api/session";
import { companyTest } from "../helpers/companyTest";
import { AddEmployeePage } from "../pages/AddEmployeePage";
import { ChangePasswordPage } from "../pages/ChangePasswordPage";
import { EmployeePage } from "../pages/EmployeePage";
import { EmployeesPage } from "../pages/EmployeesPage";
import { JoinPage } from "../pages/JoinPage";
import { ProjectsPage } from "../pages/ProjectsPage";
import { SignInPage } from "../pages/SignInPage";
import { SignUpPage } from "../pages/SignUpPage";

const GUEST = { storageState: { cookies: [], origins: [] } };

// Office Staff are Employees who sign in; the Owner is an Employee on the
// Owner Role (ADR CM-0062).
companyTest.describe("Employees who sign in", () => {
  companyTest(
    "should show the invitee as Active, when the Owner invites an Employee by email and they join from the emailed link",
    { tag: ["@pr"] },
    async ({ owner, page, browser }) => {
      const name = unique("Prabhu Saravanan");
      const email = newEmail("invitee");

      const addEmployeePage = new AddEmployeePage(page);
      await addEmployeePage.goto();
      await addEmployeePage.fill({
        name,
        email,
        department: "Project and Execution",
        role: "Site Engineer",
        wagePerDay: "1200",
        joiningDate: todayInIndia(-1),
      });
      await addEmployeePage.invite();
      await addEmployeePage.saveButton.click();
      await expect(addEmployeePage.heading(`${name} is invited`)).toBeVisible();
      await addEmployeePage.link(`Open ${name}`).click();
      const employeePage = new EmployeePage(page, "");
      await expect(employeePage.summary).toContainText("Joining Pending");

      const invitee = await (await browser.newContext(GUEST)).newPage();
      const joinPath = await emailLinkFor(email, "/join/", /^Join /);
      const joinPage = new JoinPage(invitee, joinPath);
      await joinPage.goto();
      await joinPage.createAccountLink.click();
      const signUpPage = new SignUpPage(invitee);
      await signUpPage.fillDetails({ name, email, password: PASSWORD });
      await signUpPage.enterCode(await emailCodeFor(email));
      await expect(invitee).toHaveURL(joinPath);
      await joinPage.joinButton(owner.company.name).click();
      await expect(invitee).toHaveURL(/\/app\//);
      await expect(
        new ProjectsPage(invitee).activeCompanyRow(owner.company.name),
      ).toBeVisible();
      await invitee.context().close();

      await page.reload();
      await expect(employeePage.summary).toContainText("Active");
    },
  );

  companyTest(
    "should show the invitee as Joining Pending with a shareable link, when the invitation is not accepted yet",
    async ({ owner, page }) => {
      const invitee = await inviteMember(owner.api, {
        roleId: await roleId(owner.api, "Site Engineer"),
      });

      const employeePage = new EmployeePage(page, invitee.employeeId);
      await employeePage.goto();
      await expect(employeePage.summary).toContainText("Joining Pending");
      await expect(employeePage.resendInviteButton).toBeVisible();
      await employeePage.shareInviteButton.click();
      await expect(employeePage.dialog.getByLabel("Invite link")).toHaveValue(
        /\/join\//,
      );
    },
  );

  companyTest(
    "should show the invitation as Declined, when the invitee declines it",
    async ({ owner, page, browser, playwright, baseURL }) => {
      const invitee = await inviteMember(owner.api, {
        roleId: await roleId(owner.api, "Site Engineer"),
      });
      const joinPath = await emailLinkFor(invitee.email, "/join/", /^Join /);

      const request = await newApiSession(playwright, baseURL ?? "");
      await signUpByEmail(request, {
        name: invitee.name,
        email: invitee.email,
      });
      const context = await browser.newContext({
        storageState: await request.storageState(),
      });
      const inviteePage = await context.newPage();
      const joinPage = new JoinPage(inviteePage, joinPath);
      await joinPage.goto();
      await joinPage.declineButton.click();
      await expect(joinPage.declineButton).toHaveCount(0);
      await context.close();
      await request.dispose();

      const employeePage = new EmployeePage(page, invitee.employeeId);
      await employeePage.goto();
      await expect(employeePage.summary).toContainText("Declined");
    },
  );

  companyTest(
    "should take away the Company's Projects, when the Owner deletes an Employee who signs in",
    async ({ owner, page, newMember }) => {
      const project = await createProject(owner.api);
      const member = await newMember({
        roleName: "Site Engineer",
        projectIds: [project.id],
      });
      const memberPage = await member.page();
      const memberProjects = new ProjectsPage(memberPage);
      await memberProjects.goto();
      await expect(memberProjects.projectCard(project.name)).toBeVisible();

      const employees = new EmployeesPage(page);
      await employees.goto();
      await employees.rowAction(member.name, "Delete");
      await employees.clickAndWaitFor(
        employees.alertDialog.getByRole("button", { name: /Delete/ }),
        "/delete",
      );
      // An open dialog hides the list from role locators, so the row only
      // counts as gone once the dialog has closed.
      await expect(employees.alertDialog).toHaveCount(0);
      await expect(employees.row(member.name)).toHaveCount(0);

      await memberProjects.goto();
      await expect(memberPage).toHaveURL(/\/create-company$/);
      await expect(memberProjects.projectCard(project.name)).toHaveCount(0);
      const projects = await member.api.request.get(
        "/api/construction/projects/projects",
      );
      expect(projects.status()).toBe(403);
    },
  );

  companyTest(
    "should keep every Role and list the Employee under each, when the Owner adds one with several Roles",
    async ({ page }) => {
      const name = unique("Prabhu Saravanan");
      const addEmployeePage = new AddEmployeePage(page);
      await addEmployeePage.goto();
      await addEmployeePage.fill({
        name,
        department: "Project and Execution",
        role: "Site Engineer",
        wagePerDay: "1200",
        joiningDate: todayInIndia(-1),
      });
      // The same Role twice is refused on the second.
      await addEmployeePage.addRole(2, {
        department: "Project and Execution",
        role: "Site Engineer",
      });
      await addEmployeePage.saveButton.click();
      await expect(addEmployeePage.role("Role 2")).toContainText(
        "They already have this Role",
      );
      await addEmployeePage.role("Role 2").getByRole("button").click();
      await expect(addEmployeePage.role("Role 2")).toHaveCount(0);
      await addEmployeePage.addRole(2, {
        department: "Human Resources",
        role: "Vendor",
      });
      await expect(addEmployeePage.role("Main role")).toContainText(
        "Site Engineer",
      );
      await addEmployeePage.saveButton.click();

      const employees = new EmployeesPage(page);
      await expect(employees.row(name)).toContainText("Site Engineer");
      await expect(employees.row(name)).toContainText("Vendor");

      await employees.row(name).getByRole("link", { name }).click();
      const employeePage = new EmployeePage(page, "");
      await expect(employeePage.summary).toContainText(
        "Site Engineer (Project and Execution), Vendor (Human Resources)",
      );
      await addEmployeePage
        .role("Role 2")
        .getByRole("button", { name: "Remove Role 2" })
        .click();
      await employeePage.clickAndWaitFor(addEmployeePage.saveButton, "/update");
      await employees.goto();
      await employees.searchBox.fill(name);
      await expect(employees.row(name)).toContainText("Site Engineer");
      await expect(employees.row(name)).not.toContainText("Vendor");
    },
  );

  companyTest(
    "should list the Owner on the Owner Role with their Role and sign-in fixed, when the Owner opens Employees",
    async ({ owner, page, newMember }) => {
      const member = await newMember({
        roleName: "Site Engineer",
        name: unique("Karthik R"),
      });
      const employees = new EmployeesPage(page);
      await employees.goto();
      await employees.searchBox.fill(member.name);
      await expect(employees.row(member.name)).toBeVisible();
      await expect(employees.row(owner.name)).toHaveCount(0);

      await employees.searchBox.fill(owner.name);
      await expect(employees.row(owner.name)).toContainText("Owner");
      // The Owner's Employee is never made Inactive or deleted.
      await page
        .getByRole("button", { name: `Actions for ${owner.name}` })
        .click();
      await expect(employees.menuItem("Delete")).toHaveCount(0);
      await expect(employees.menuItem("Deactivate")).toHaveCount(0);
      await employees.menuItem("Edit").click();
      const ownerPage = new EmployeePage(page, "");
      await expect(ownerPage.roleSelect).toBeDisabled();
      await expect(ownerPage.canSignInSwitch).toBeChecked();
      await expect(ownerPage.canSignInSwitch).toBeDisabled();
      await expect(ownerPage.setPasswordButton).toHaveCount(0);
    },
  );

  companyTest(
    "should make the Employee choose a new password, when the Owner sets one for them",
    async ({ newMember, page, playwright, baseURL }) => {
      const member = await newMember({ roleName: "Site Engineer" });
      const employeePage = new EmployeePage(page, member.employeeId);
      await employeePage.goto();
      await employeePage.setPasswordButton.click();
      const dialog = page.getByRole("dialog", { name: "Set password" });
      await dialog.getByLabel("New password").fill("owner-set-pass-77");
      await dialog.getByRole("button", { name: "Set password" }).click();
      await expect(dialog).toHaveCount(0);

      const request = await newApiSession(playwright, baseURL ?? "");
      await signInByMobile(request, member.mobile, "owner-set-pass-77");
      const memberPage = await page
        .context()
        .browser()
        ?.newContext({
          storageState: await request.storageState(),
        });
      const tab = await memberPage?.newPage();
      await tab?.goto("/app/projects");
      await expect(tab ?? page).toHaveURL("/change-password");
      await memberPage?.close();
      await request.dispose();
    },
  );

  companyTest(
    "should ask for a new password at sign-in, when the Owner removes an unused sign-in and turns it on again with another password",
    async ({ owner, page, browser }) => {
      const mobile = newMobile();
      const member = await addMember(owner.api, {
        roleId: await roleId(owner.api, "Site Engineer"),
        email: null,
        mobile,
      });
      const employeePage = new EmployeePage(page, member.employeeId);
      const form = new AddEmployeePage(page);
      await employeePage.goto();
      await employeePage.canSignInSwitch.click();
      await employeePage.clickAndWaitFor(form.saveButton, "/update");
      await expect(page).toHaveURL(/\/employees$/);

      await employeePage.goto();
      await form.signIn("second-time-pass-8");
      await employeePage.clickAndWaitFor(form.saveButton, "/update");
      await expect(page).toHaveURL(/\/employees$/);

      const theirs = await (await browser.newContext(GUEST)).newPage();
      const signInPage = new SignInPage(theirs);
      await signInPage.goto();
      await signInPage.signInByMobile(
        mobile.replace("+91", ""),
        "second-time-pass-8",
      );
      await expect(new ChangePasswordPage(theirs).pageHeading).toBeVisible();
      await theirs.context().close();
    },
  );

  companyTest(
    "should say on Edit that the password was not set, when the Employee removed before had chosen their own",
    async ({ page, newMember }) => {
      const member = await newMember({ roleName: "Site Engineer" });
      const employeePage = new EmployeePage(page, member.employeeId);
      const form = new AddEmployeePage(page);
      await employeePage.goto();
      await employeePage.canSignInSwitch.click();
      await employeePage.clickAndWaitFor(form.saveButton, "/update");
      await expect(page).toHaveURL(/\/employees$/);

      await employeePage.goto();
      await form.signIn("second-time-pass-8");
      await form.saveButton.click();
      await expect(employeePage.passwordAlert).toContainText(
        "The password was not set",
      );
      await expect(employeePage.summary).toContainText("Joining Pending");
    },
  );

  companyTest(
    "should say on Edit that only the mobile signs them in, when someone else already has the Employee's email",
    async ({ owner, page, browser, playwright, baseURL }) => {
      const email = newEmail("someone-else");
      const request = await newApiSession(playwright, baseURL ?? "");
      await signUpByEmail(request, { name: "Someone Else", email });
      await request.dispose();
      const invitee = await inviteMember(owner.api, {
        roleId: await roleId(owner.api, "Site Engineer"),
        email,
      });
      const mobile = newMobile();

      const employeePage = new EmployeePage(page, invitee.employeeId);
      const form = new AddEmployeePage(page);
      await employeePage.goto();
      await form.mobileField.fill(mobile.replace("+91", ""));
      await employeePage.clickAndWaitFor(form.saveButton, "/update");
      await expect(page).toHaveURL(/\/employees$/);
      await employeePage.goto();
      await employeePage.setPasswordButton.click();
      await employeePage.dialog
        .getByLabel("New password")
        .fill("first-time-pass-7");
      await employeePage.dialog
        .getByRole("button", { name: "Set password" })
        .click();
      await expect(employeePage.passwordAlert).toContainText(
        "signs in with their mobile",
      );
      await expect(employeePage.summary).toContainText("Active");
      await employeePage.goto();
      await expect(employeePage.signInStatus).toContainText(
        "with their mobile and their password",
      );

      const theirs = await (await browser.newContext(GUEST)).newPage();
      const signInPage = new SignInPage(theirs);
      await signInPage.goto();
      await signInPage.signInByMobile(
        mobile.replace("+91", ""),
        "first-time-pass-7",
      );
      await expect(new ChangePasswordPage(theirs).pageHeading).toBeVisible();
      await theirs.context().close();
    },
  );
});
