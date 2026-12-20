import type { Page } from "@playwright/test";

import type { AttendanceStatus } from "./EmployeeAttendancePage";
import { HrmsPage } from "./HrmsPage";

/** HRMS → Attendance → All Employees (ADR CM-0057, CM-0058). */
export class AllEmployeesAttendancePage extends HrmsPage {
  constructor(page: Page) {
    super(page, "/attendance/employees");
  }

  /** The sheet that marks many Employees at once. */
  public async openMarkMany() {
    await this.page.getByRole("tab", { name: "Mark many" }).click();
  }

  /** An Employee on the list; `label` as on the sheet. */
  public listRow(label: string) {
    return this.page
      .getByRole("row", { name: label, exact: true })
      .or(
        this.page
          .getByRole("list", { name: "Attendance" })
          .getByRole("listitem", { name: label, exact: true }),
      );
  }

  public get searchBox() {
    return this.page.getByRole("searchbox", { name: "Search Employees" });
  }

  public get departmentFilter() {
    return this.page.getByRole("combobox", { name: "Department" });
  }

  public period(name: string) {
    return this.page
      .getByRole("tablist", { name: "Period" })
      .getByRole("tab", { name });
  }

  /** Opens the Employee's day beside the list. */
  public async open(label: string) {
    await this.listRow(label)
      .getByRole("button", { name: /^(Take attendance|Details)/ })
      .click();
    return this.page.getByRole("dialog", { name: label });
  }

  public get form() {
    return this.page.getByRole("form", { name: "Employee attendance" });
  }

  /** `label`: the Employee, and their Project too when they are on several. */
  public row(label: string) {
    return this.form.getByRole("listitem", { name: label, exact: true });
  }

  public statusButton(label: string, status: AttendanceStatus) {
    return this.form.getByRole("button", {
      name: `${label} ${status}`,
      exact: true,
    });
  }

  public get saveButton() {
    return this.form.getByRole("button", { name: /^Save/ });
  }

  public filter(name: string) {
    return this.form.getByRole("tab", { name: new RegExp(`^${name}`) });
  }
}
