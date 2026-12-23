import { expect, type Locator, type Page } from "@playwright/test";

/** The signed-in Employee's own Check In or Check Out, on every page (ADR CM-0076). */
export class CheckInBar {
  constructor(private readonly page: Page) {}

  public get bar(): Locator {
    return this.page.getByRole("region", { name: "Your check-in" });
  }

  public button(action: "Check In" | "Check Out"): Locator {
    return this.bar.getByRole("button", { name: action, exact: true });
  }

  /** The camera screen it opens: submits `action`, then goes back to the page. */
  public async submit(action: "Check In" | "Check Out") {
    const screen = this.page.getByRole("dialog");
    const turnOn = screen.getByRole("button", { name: "Turn on camera" });
    const submit = screen.getByRole("button", { name: action, exact: true });
    await expect(async () => {
      if (await turnOn.isVisible()) await turnOn.click();
      await expect(submit).toBeEnabled({ timeout: 1_000 });
    }).toPass();
    await submit.click();
    await screen
      .getByRole("button", { name: "Done, back to the page" })
      .click();
    await expect(screen).toBeHidden();
  }
}
