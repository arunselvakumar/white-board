import { expect } from "@playwright/test";

import { BasePage } from "./BasePage";
import { ChangePasswordDialog } from "./ChangePasswordDialog";

/**
 * The signed-in shell around every /app screen: the sidebar (account row,
 * main menu, Switch Company) and, on a phone, its slim top bar.
 */
export abstract class AppShellPage extends BasePage {
  public get switchCompanyRow() {
    return this.page.getByRole("button", { name: /^Switch Company\b/ });
  }

  /**
   * Switch Company with `name` as the Active Company: the row says so in its
   * accessible name (ADR-0051), which is what these specs read.
   */
  public activeCompanyRow(name: string) {
    return this.page.getByRole("button", {
      name: `Switch Company. Active Company: ${name}`,
      exact: true,
    });
  }

  public get accountMenuButton() {
    return this.page.getByRole("button", { name: /^Account menu for / });
  }

  /**
   * The bell sits in the sidebar's account row from `md` up and in the
   * phone bar below it (ADR-0050); there is no banner landmark on a wide
   * screen, so find it by name.
   */
  public get notificationsButton() {
    return this.page.getByRole("button", { name: /^Notifications/ }).first();
  }

  /**
   * On a phone the sidebar is a sheet behind "Toggle Sidebar" (ADR-0050),
   * so Switch Company, the account menu and the sidebar bell exist only once
   * it is open; on a desktop it is always open and this does nothing. A
   * click can land before React handles it: click until the sheet opens.
   */
  public async openSidebar() {
    const trigger = this.page.getByRole("button", { name: "Toggle Sidebar" });
    if (!(await trigger.isVisible())) return;
    const sheet = this.page.getByRole("dialog", { name: "Sidebar" });
    await expect(async () => {
      if (!(await sheet.isVisible())) await trigger.click({ timeout: 1_000 });
      await expect(sheet).toBeVisible({ timeout: 1_000 });
    }).toPass();
  }

  /**
   * The row is in the server's HTML, so on a page just loaded a click can
   * land before React handles it and do nothing: click until the modal opens.
   */
  public async switchCompany(name: string) {
    const modal = this.page.getByRole("dialog", { name: "Switch Company" });
    await expect(async () => {
      if (!(await modal.isVisible()))
        await this.switchCompanyRow.click({ timeout: 1_000 });
      await expect(modal).toBeVisible({ timeout: 1_000 });
    }).toPass();
    await modal.getByRole("button", { name }).click();
  }

  /**
   * The menu's link to a screen inside Departments, Workspace or Masters: the
   * main menu lists those only while it is searched (ADR CM-0060). Opening one
   * clears the search.
   */
  public async searchedMenuLink(name: string) {
    await this.page.getByRole("searchbox", { name: "Search menu" }).fill(name);
    return this.menuLink(name);
  }

  /** The account menu's Change Password; a click can land before React handles it. */
  public async openChangePassword() {
    const dialog = new ChangePasswordDialog(this.page);
    const item = this.menuItem("Change Password");
    await expect(async () => {
      if (!(await item.isVisible()))
        await this.accountMenuButton.click({ timeout: 1_000 });
      await item.click({ timeout: 1_000 });
      await expect(dialog.form).toBeVisible({ timeout: 1_000 });
    }).toPass();
    return dialog;
  }

  public async signOut() {
    await this.accountMenuButton.click();
    await this.menuItem("Sign out").click();
  }
}
