import { expect } from "@playwright/test";

import { BasePage } from "./BasePage";

export class ChooseCompanyPage extends BasePage {
  public get url() {
    return "/choose-company";
  }

  public get pageHeading() {
    return this.heading("Choose a Company");
  }

  public company(name: string) {
    return this.page.getByRole("listitem").filter({ hasText: name });
  }

  public openButton(name: string) {
    return this.button(`Open ${name}`);
  }

  /**
   * The buttons are in the server's HTML, so a click can land before React
   * handles it and do nothing: click until the page is left.
   */
  public async open(name: string) {
    await expect(async () => {
      if (new URL(this.page.url()).pathname === this.url)
        await this.openButton(name).click({ timeout: 1_000 });
      await expect(this.page).not.toHaveURL(this.url, { timeout: 3_000 });
    }).toPass();
  }
}
