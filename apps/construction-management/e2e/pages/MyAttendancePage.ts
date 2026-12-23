import type { Page } from "@playwright/test";

import { HrmsPage } from "./HrmsPage";

export class MyAttendancePage extends HrmsPage {
  constructor(page: Page) {
    super(page, "/attendance/my");
  }

  /** In the page itself: the shell's check-in bar has the same words. */
  public get checkInButton() {
    return this.main.getByRole("button", { name: "Check In", exact: true });
  }

  public get checkOutButton() {
    return this.main.getByRole("button", { name: "Check Out", exact: true });
  }

  public get today() {
    return this.section("Today");
  }
}
