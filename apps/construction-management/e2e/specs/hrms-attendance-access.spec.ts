import { expect } from "@playwright/test";

import {
  createHoliday,
  createLeaveStructure,
  createOfficeBranch,
  createSalaryStructure,
  createShift,
} from "../api/hrms";
import {
  createEmployee,
  createVendor,
  markEmployeeAttendance,
  todayInIndia,
} from "../api/labour";
import type { Grants } from "../api/organization";
import {
  accessTest,
  expectNoAccess,
  expectViewOnly,
  writeControls,
} from "../helpers/accessTest";
import { AllEmployeesAttendancePage } from "../pages/AllEmployeesAttendancePage";
import { EmployeeAttendancePage } from "../pages/EmployeeAttendancePage";
import { ProjectFormPage } from "../pages/ProjectFormPage";
import { TransactionsPage } from "../pages/TransactionsPage";
import { VendorAttendancePage } from "../pages/VendorAttendancePage";
import { WagesPage } from "../pages/WagesPage";

const CONFIGURATION = "/app/hrms/configuration";
const HRMS_MENUS = [
  "hrms.hrms",
  "hrms.holidays",
  "hrms.settings",
  "hrms.shifts",
  "hrms.leave_structures",
  "hrms.salary_structures",
  "hrms.employees",
];
const VIEW_ONLY = "Your Role can view this but not change it.";

accessTest.describe("HRMS Configuration, as the Role allows", () => {
  accessTest(
    "should show every page without a way to change it, when the Role only grants View",
    async ({ owner, newMember, page: ownerPage }) => {
      const today = todayInIndia();
      await createHoliday(owner.api, { name: "Founders' Day", date: today });
      await createOfficeBranch(owner.api, {
        name: "Anna Salai Office",
        latitude: 13.0604,
        longitude: 80.2496,
        radiusMetres: 200,
        memberIds: [],
      });
      await createShift(owner.api, "Day shift");
      await createLeaveStructure(owner.api, {
        name: "Site staff",
        leaveType: "Casual Leave",
      });
      const structure = await createSalaryStructure(owner.api);
      const grants: Grants = Object.fromEntries(
        HRMS_MENUS.map((menu) => [menu, ["read"]]),
      );
      const member = await newMember({ grants });
      const page = await member.page();

      const pages = [
        ["holidays", "Founders' Day"],
        ["branches", "Anna Salai Office"],
        ["shifts", "Day shift"],
        ["shift-management", member.name],
        ["leave-types", "Casual Leave"],
        ["salary-structures", "Office staff"],
        ["employees", member.name],
        ["settings", "Grace period"],
      ] as const;
      for (const [path, shows] of pages)
        await expectViewOnly(page, `${CONFIGURATION}/${path}`, shows);
      await expect(page.getByLabel("Grace period")).toBeDisabled();
      await expect(page.getByRole("switch").first()).toBeDisabled();
      await expect(page.getByRole("radio").first()).toBeDisabled();

      await expectViewOnly(
        page,
        `${CONFIGURATION}/leave-types`,
        "Site staff",
        () => page.getByRole("tab", { name: "Structures" }).click(),
      );
      const structurePath = `${CONFIGURATION}/salary-structures`;
      await expectViewOnly(page, `${structurePath}/${structure.id}`, VIEW_ONLY);
      await expect(page.getByLabel("Name", { exact: true })).toBeDisabled();
      await expectNoAccess(
        page,
        `${structurePath}/new`,
        "adding salary structures",
      );

      // The same locator finds the controls for the Owner.
      for (const [path] of pages) {
        await ownerPage.goto(`${CONFIGURATION}/${path}`);
        await expect(writeControls(ownerPage).first()).toBeVisible();
      }
    },
  );

  accessTest(
    "should offer just the actions granted, when the Role may change part of HRMS Configuration",
    async ({ owner, newMember }) => {
      await createHoliday(owner.api, {
        name: "Founders' Day",
        date: todayInIndia(),
      });
      await createShift(owner.api, "Day shift");
      const page = await (
        await newMember({
          grants: {
            "hrms.hrms": ["read"],
            "hrms.holidays": ["read", "create", "update"],
            "hrms.shifts": ["read", "delete"],
            "hrms.settings": ["read", "update"],
          },
        })
      ).page();
      const menuItems = page.getByRole("menuitem");

      await page.goto(`${CONFIGURATION}/holidays`);
      await expect(
        page.getByRole("button", { name: "Add Holiday" }),
      ).toBeVisible();
      await page
        .getByRole("button", { name: "Actions for Founders' Day" })
        .click();
      await expect(menuItems).toHaveText(["Edit"]);
      await page.keyboard.press("Escape");

      await page.goto(`${CONFIGURATION}/shifts`);
      await page.getByRole("button", { name: "Actions for Day shift" }).click();
      await expect(menuItems).toHaveText(["Delete"]);
      await page.keyboard.press("Escape");
      await expect(page.getByRole("button", { name: "Add Shift" })).toHaveCount(
        0,
      );

      await page.goto(`${CONFIGURATION}/settings`);
      await page.getByLabel("Grace period").fill("20");
      await page.getByRole("button", { name: "Save changes" }).click();
      await expect(
        page.getByRole("status").filter({ hasText: "Changes saved." }),
      ).toBeVisible();
    },
  );
});

accessTest.describe("Attendance, as the Role allows", () => {
  accessTest(
    "should show each day without a way to mark or clear it, when the Role only grants View",
    async ({ owner, project, newMember }) => {
      const on = { projectId: project.id };
      const marked = await createEmployee(owner.api, on);
      const unmarked = await createEmployee(owner.api, on);
      const vendor = await createVendor(owner.api, {
        projectIds: [project.id],
      });
      await markEmployeeAttendance(owner.api, {
        ...on,
        date: todayInIndia(),
        employeeIds: [marked.id],
      });
      const member = await newMember({
        grants: {
          "projects.project": ["read"],
          "labour.attendance": ["read"],
          "hrms.hrms": ["read"],
          // All Employees needs both Attendance menus (ADR CM-0071).
          "hrms.attendance": ["read"],
        },
        projectIds: [project.id],
      });
      const page = await member.page();

      const sheet = new EmployeeAttendancePage(page, project.id);
      await sheet.goto();
      const row = (name: string) =>
        sheet.form.getByRole("listitem", { name, exact: true });
      await expect(row(marked.name)).toContainText("Present");
      await expect(row(unmarked.name)).toContainText("Not marked");
      await expect(sheet.form.getByRole("checkbox")).toHaveCount(0);
      await expect(writeControls(page)).toHaveCount(0);

      const vendors = new VendorAttendancePage(page, project.id);
      await expectViewOnly(page, vendors.url, vendor.name);
      await expect(page.getByText("Not recorded")).toBeVisible();

      const all = new AllEmployeesAttendancePage(page);
      await all.goto();
      await expect(all.listRow(marked.name)).toBeVisible();
      await expect(writeControls(page)).toHaveCount(0);
      await expect(page.getByRole("tab", { name: "Mark many" })).toHaveCount(0);
      const day = await all.open(unmarked.name);
      await expect(
        day.getByText(
          "Not marked. Your Role can view this day but not change it.",
        ),
      ).toBeVisible();
      await expect(
        day.getByRole("button", { name: /^(Save|Clear|Check In)/ }),
      ).toHaveCount(0);

      // An old link to the marking sheet opens the list.
      await page.goto(`${all.url}?view=mark`);
      await expect(all.listRow(marked.name)).toBeVisible();
    },
  );

  accessTest(
    "should let a member mark a new day but not change a saved one, when the Role grants View and Add",
    async ({ owner, project, newMember }) => {
      const on = { projectId: project.id };
      const marked = await createEmployee(owner.api, on);
      const unmarked = await createEmployee(owner.api, on);
      await markEmployeeAttendance(owner.api, {
        ...on,
        date: todayInIndia(),
        employeeIds: [marked.id],
      });
      const member = await newMember({
        grants: {
          "projects.project": ["read"],
          "labour.attendance": ["read", "create"],
        },
        projectIds: [project.id],
      });
      const sheet = new EmployeeAttendancePage(await member.page(), project.id);
      await sheet.goto();
      await expect(sheet.statusButton(marked.name, "Present")).toHaveCount(0);
      // The member is an Employee on the Project too (ADR CM-0062).
      await sheet.statusButton(unmarked.name, "Present").click();
      await sheet.statusButton(member.name, "Present").click();
      await sheet.saveButton.click();
      await expect(
        sheet.form.getByText("3 saved", { exact: true }),
      ).toBeVisible();
      // Every day is saved, and changing one needs Edit.
      await expect(sheet.statusButton(unmarked.name, "Present")).toHaveCount(0);
      await expect(sheet.statusButton(member.name, "Present")).toHaveCount(0);
      await expect(sheet.saveButton).toHaveCount(0);
      await expect(sheet.button("Mark all present")).toHaveCount(0);
    },
  );

  accessTest(
    "should let a member clear a saved day without changing it, when the Role grants View and Delete",
    async ({ owner, project, newMember }) => {
      const employee = await createEmployee(owner.api, {
        projectId: project.id,
      });
      await markEmployeeAttendance(owner.api, {
        projectId: project.id,
        date: todayInIndia(),
        employeeIds: [employee.id],
      });
      const member = await newMember({
        grants: {
          "projects.project": ["read"],
          "labour.attendance": ["read", "delete"],
        },
        projectIds: [project.id],
      });
      const page = await member.page();
      const sheet = new EmployeeAttendancePage(page, project.id);
      await sheet.goto();
      await page.getByLabel(`Select ${employee.name}`).check();
      await expect(
        page.getByRole("group", { name: "Bulk actions" }).getByRole("button"),
      ).toHaveText(["Clear day (1)"]);
      await sheet.button("Clear day (1)").click();
      await sheet.alertDialog
        .getByRole("button", { name: "Clear day" })
        .click();
      await expect(
        sheet.form.getByRole("listitem", { name: employee.name, exact: true }),
      ).toContainText("Not marked");
    },
  );
});

accessTest.describe("Wages and the Project form, as the Role allows", () => {
  accessTest(
    "should offer Pay, Cancel and Delete Project only to the members whose Roles allow them",
    async ({ owner, project, newMember, page: ownerPage }) => {
      const transactions = new TransactionsPage(ownerPage, project.id);
      await transactions.goto();
      await transactions.record({
        direction: "Payment In",
        amount: "5000",
        account: "Company's Cash Account",
      });
      const employee = await createEmployee(owner.api, {
        projectId: project.id,
      });
      const vendor = await createVendor(owner.api, {
        projectIds: [project.id],
      });
      await markEmployeeAttendance(owner.api, {
        projectId: project.id,
        date: todayInIndia(),
        employeeIds: [employee.id],
      });
      const ownWages = new WagesPage(ownerPage, project.id);
      await ownWages.goto();
      await ownWages.pay(employee.name, { amount: "300" });

      const project_ = { projectIds: [project.id] };
      const viewer = await (
        await newMember({
          ...project_,
          grants: {
            "projects.project": ["read", "update"],
            "labour.labour": ["read"],
            "labour.vendor": ["read"],
            "finance.payments": ["read"],
          },
        })
      ).page();
      const wages = new WagesPage(viewer, project.id);
      await wages.goto();
      await expect(wages.balanceRow(employee.name)).toBeVisible();
      await expect(writeControls(viewer)).toHaveCount(0);
      await wages.button(employee.name).click();
      await expect(wages.dialog.getByText("Balance").first()).toBeVisible();
      await expect(
        wages.dialog.getByRole("button", { name: "Cancel payment" }),
      ).toHaveCount(0);
      await viewer.keyboard.press("Escape");
      await wages.tab("Payments").click();
      await expect(wages.balanceRow(employee.name)).toBeVisible();
      await expect(writeControls(viewer)).toHaveCount(0);

      // Update without Delete: the form saves, and nothing deletes.
      const form = new ProjectFormPage(viewer, project.id);
      await form.goto();
      await expect(form.saveButton).toBeVisible();
      await expect(form.button("Delete Project")).toHaveCount(0);
      const ownForm = new ProjectFormPage(ownerPage, project.id);
      await ownForm.goto();
      await expect(ownForm.button("Delete Project")).toBeVisible();

      // Vendors are paid under their own menu.
      const payer = await (
        await newMember({
          ...project_,
          grants: {
            "projects.project": ["read"],
            "labour.labour": ["read", "delete"],
            "labour.vendor": ["read", "create"],
            "finance.payments": ["read"],
          },
        })
      ).page();
      const payerWages = new WagesPage(payer, project.id);
      await payerWages.goto();
      await expect(payerWages.balanceRow(employee.name)).toBeVisible();
      await expect(payerWages.button(`Pay ${employee.name}`)).toHaveCount(0);
      await payerWages.tab("Vendor").click();
      await expect(payerWages.button(`Pay ${vendor.name}`)).toBeVisible();
      await payerWages.tab("Payments").click();
      await payerWages.button(`Cancel payment to ${employee.name}`).click();
      await payerWages.alertDialog
        .getByRole("button", { name: "Cancel payment" })
        .click();
      await expect(payerWages.alertDialog).toHaveCount(0);
      await expect(
        payerWages.button(`Cancel payment to ${employee.name}`),
      ).toHaveCount(0);
    },
  );
});
