import { expect } from "@playwright/test";

import { createEmployee, createVendor } from "../api/labour";
import {
  createBillingAddress,
  createSequenceRule,
  type Grants,
} from "../api/organization";
import { createProject } from "../api/projects";
import {
  accessTest,
  expectNoAccess,
  expectViewOnly,
  writeControls,
} from "../helpers/accessTest";
import { AddEmployeePage } from "../pages/AddEmployeePage";
import { EditStaffPage } from "../pages/EditStaffPage";
import { EmployeePage } from "../pages/EmployeePage";
import { EmployeesPage } from "../pages/EmployeesPage";
import { StaffPage } from "../pages/StaffPage";

const VENDORS = "/app/staff/vendors";
const VIEW_ONLY = "Your Role can view this but not change it.";

accessTest.describe("Staff, as the Role allows", () => {
  accessTest(
    "should show Employees, Vendors and Office Staff without a way to change them, when the Role only grants View",
    async ({ owner, project, newMember, page: ownerPage }) => {
      const employee = await createEmployee(owner.api, {
        projectId: project.id,
      });
      const vendor = await createVendor(owner.api);
      const colleague = await newMember({ grants: {} });
      const member = await newMember({
        grants: {
          "masters.labours": ["read"],
          "masters.vendors": ["read"],
          "organization.team_members": ["read"],
        },
      });
      const page = await member.page();

      const employees = new EmployeesPage(page);
      await employees.goto();
      await expect(employees.row(employee.name)).toBeVisible();
      await expect(employees.addEmployeeLink).toHaveCount(0);
      await expect(employees.importButton).toHaveCount(0);
      await expect(employees.main.getByRole("checkbox")).toHaveCount(0);
      // Reading who was on which Project stays.
      await employees.button(`Actions for ${employee.name}`).click();
      await expect(page.getByRole("menuitem")).toHaveText(["Transfer history"]);
      await page.keyboard.press("Escape");

      const employeePage = new EmployeePage(page, employee.id);
      await employeePage.goto();
      await expect(
        employeePage.heading(employee.name, { level: 1 }),
      ).toBeVisible();
      await expect(employeePage.field("Employee name")).toBeDisabled();
      await expect(
        page.getByRole("combobox", { name: "Labour Category" }),
      ).toBeDisabled();
      await expect(
        page.getByRole("switch", { name: "Can sign in" }),
      ).toBeDisabled();
      await expect(page.getByText(VIEW_ONLY)).toBeVisible();
      await expect(writeControls(page)).toHaveCount(0);
      await expectNoAccess(
        page,
        new AddEmployeePage(page).url,
        "adding Employees",
      );

      await expectViewOnly(page, VENDORS, vendor.name);
      await page.getByRole("link", { name: vendor.name }).click();
      await expect(page.getByLabel("Vendor name")).toBeDisabled();
      await expect(
        page.getByLabel("Shift 1 category 1 Labour Category"),
      ).toBeDisabled();
      await expect(page.getByText(VIEW_ONLY)).toBeVisible();
      await expect(writeControls(page)).toHaveCount(0);
      await expectNoAccess(page, `${VENDORS}/new`, "adding Vendors");

      await expectViewOnly(page, new StaffPage(page).url, colleague.name);
      const staff = new EditStaffPage(page, colleague.id);
      await staff.goto();
      await expect(staff.field("Name")).toBeDisabled();
      await expect(
        page.getByRole("radio", { name: "Normal staff member" }),
      ).toBeDisabled();
      await expect(writeControls(page)).toHaveCount(0);
      await staff.tab("Role").click();
      await expect(page.getByRole("combobox", { name: "Role" })).toBeDisabled();
      await expect(writeControls(page)).toHaveCount(0);

      // The same locators find the controls for the Owner.
      const ownEmployees = new EmployeesPage(ownerPage);
      await ownEmployees.goto();
      await expect(ownEmployees.addEmployeeLink).toBeVisible();
      await expect(ownEmployees.importButton).toBeVisible();
      await new EmployeePage(ownerPage, employee.id).goto();
      await expect(ownerPage.getByLabel("Employee name")).toBeEnabled();
      await expect(writeControls(ownerPage)).toHaveText([
        "Upload photo",
        "Take photo",
        "Add document",
        "Add",
        "Save",
      ]);
    },
  );

  accessTest(
    "should offer just the actions granted, when the Role may change Staff records",
    async ({ owner, project, newMember }) => {
      const employee = await createEmployee(owner.api, {
        projectId: project.id,
      });
      const second = await createProject(owner.api);
      const vendor = await createVendor(owner.api);
      const colleague = await newMember({ grants: {} });
      const grants: Grants = {
        "projects.project": ["read"],
        "masters.labours": ["read", "create", "update"],
        "labour.labour": ["read", "transfer"],
        "masters.vendors": ["read", "delete"],
        "organization.team_members": ["read", "update"],
      };
      const member = await newMember({
        grants,
        projectIds: [project.id, second.id],
      });
      const page = await member.page();
      const menuItems = page.getByRole("menuitem");

      const employees = new EmployeesPage(page);
      await employees.goto();
      await expect(employees.addEmployeeLink).toBeVisible();
      await expect(employees.importButton).toBeVisible();
      await page.getByLabel(`Select ${employee.name}`).check();
      await expect(employees.button("Transfer selected")).toBeVisible();
      await employees.button(`Actions for ${employee.name}`).click();
      await expect(menuItems).toHaveText([
        "Edit",
        "Transfer",
        "Transfer history",
        "Deactivate",
      ]);
      await employees.menuItem("Edit").click();
      const employeePage = new EmployeePage(page, employee.id);
      await employeePage.field("Address").fill("12 Anna Nagar, Madurai");
      // Labour Categories are another menu, which this Role can't add to.
      await expect(employeePage.button("Add Labour Category")).toHaveCount(0);
      await employeePage.button("Save").click();
      await expect(page).toHaveURL(/\/app\/staff\/employees$/);

      await page.goto(VENDORS);
      await page
        .getByRole("button", { name: `Actions for ${vendor.name}` })
        .click();
      await expect(menuItems).toHaveText(["Delete"]);
      await page.keyboard.press("Escape");

      const staff = new StaffPage(page);
      await staff.goto();
      await expect(staff.addUserLink).toHaveCount(0);
      await staff.button(`Actions for ${colleague.name}`).click();
      await expect(menuItems).toHaveText(["Edit"]);
      await staff.menuItem("Edit").click();
      const edit = new EditStaffPage(page, colleague.id);
      await expect(edit.saveDetailsButton).toBeVisible();
      await expect(edit.setPasswordButton).toBeVisible();
      await edit.field("Address").fill("Flat 4, Chennai");
      await edit.saveDetailsButton.click();
      await expect(edit.status("Saved.")).toBeVisible();
    },
  );
});

accessTest.describe("Settings, as the Role allows", () => {
  const PAGES = [
    ["billing-addresses", "Head office", "Billing addresses"],
    ["sequence-ids", "All projects (default)", "Sequence IDs"],
    ["backdated-entry", "Default limits", "Back-dated Entry"],
    ["grn-fields", "Shown", "GRN fields"],
  ] as const;

  accessTest(
    "should show each setting without a way to change it, when the Role only grants View",
    async ({ owner, newMember }) => {
      await createBillingAddress(owner.api);
      await createSequenceRule(owner.api);
      const viewer = await (
        await newMember({ grants: { "organization.settings": ["read"] } })
      ).page();
      for (const [path, shows] of PAGES)
        await expectViewOnly(viewer, `/app/settings/${path}`, shows);
      await expect(viewer.getByRole("switch").first()).toBeDisabled();
      await viewer.goto("/app/settings/backdated-entry");
      await expect(
        viewer.getByLabel("Restrict creating entries older than"),
      ).toBeDisabled();
      await expect(viewer.getByText(VIEW_ONLY)).toBeVisible();

      const stranger = await (await newMember({ grants: {} })).page();
      for (const [path, , title] of PAGES)
        await expectNoAccess(stranger, `/app/settings/${path}`, title);
    },
  );

  accessTest(
    "should let a member save a setting without Add or Delete, when the Role grants View and Edit",
    async ({ owner, newMember }) => {
      await createBillingAddress(owner.api);
      await createSequenceRule(owner.api);
      const page = await (
        await newMember({
          grants: { "organization.settings": ["read", "update"] },
        })
      ).page();

      await page.goto("/app/settings/billing-addresses");
      await page
        .getByRole("button", { name: "Actions for Head office" })
        .click();
      await expect(page.getByRole("menuitem")).toHaveText(["Edit"]);
      await page.keyboard.press("Escape");
      await expect(
        page.getByRole("button", { name: "Add billing address" }),
      ).toHaveCount(0);

      await page.goto("/app/settings/sequence-ids");
      await expect(writeControls(page)).toHaveText(["Edit"]);

      await page.goto("/app/settings/grn-fields");
      await page.getByRole("switch").first().click();
      await page.getByRole("button", { name: "Save changes" }).click();
      await expect(
        page.getByRole("status").filter({ hasText: "Changes saved." }),
      ).toBeVisible();

      await page.goto("/app/settings/backdated-entry");
      await expect(
        page.getByRole("button", { name: "Save changes" }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: /^Override / }).first(),
      ).toBeVisible();
    },
  );
});
