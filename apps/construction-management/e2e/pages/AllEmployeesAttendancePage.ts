import type { Page } from "@playwright/test";

import type { AttendanceStatus } from "./EmployeeAttendancePage";
import { HrmsPage } from "./HrmsPage";

/** HRMS → Attendance → All Employees (ADR CM-0057). */
export class AllEmployeesAttendancePage extends HrmsPage {
  constructor(page: Page) {
    super(page, "/attendance/employees");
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
