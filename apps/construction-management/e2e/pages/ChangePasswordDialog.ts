import type { Locator, Page } from "@playwright/test";

/** Change Password in the account menu, on any page of the app. */
export class ChangePasswordDialog {
  constructor(private readonly page: Page) {}

  public get form(): Locator {
    return this.page.getByRole("dialog", { name: "Change Password" });
  }

  /** What the form gives way to once the password is saved. */
  public get changed(): Locator {
    return this.page.getByRole("dialog", { name: "Password changed" });
  }

  public get doneButton(): Locator {
    return this.changed.getByRole("button", { name: "Done" });
  }

  public get currentPasswordField(): Locator {
    return this.form.getByRole("textbox", { name: "Current password" });
  }

  public async change(current: string, next: string, confirm = next) {
    await this.currentPasswordField.fill(current);
    await this.form
      .getByRole("textbox", { name: "New password", exact: true })
      .fill(next);
    await this.form
      .getByRole("textbox", { name: "Confirm new password" })
      .fill(confirm);
    await this.form.getByRole("button", { name: "Change password" }).click();
  }
}
