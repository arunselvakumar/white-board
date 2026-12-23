import { expect, type Locator } from "@playwright/test";

import { ProjectPage } from "./ProjectPage";

/** Attendance → Check-In: find a person, then check them in or out (ADR CM-0043). */
export class CheckInPage extends ProjectPage {
  public get url() {
    return `${this.base}/attendance/check-in`;
  }

  public get searchBox() {
    return this.page.getByRole("searchbox", { name: "Search people" });
  }

  public group(name: "Employees" | "Vendors") {
    return this.page.getByRole("region", { name });
  }

  /** A person's card: their name, role, ID, phone and today's state. */
  public person(name: string) {
    return this.page.getByRole("link", { name: new RegExp(name) });
  }

  /** The capture screen, which covers the whole window. */
  public capture(name: string) {
    return this.page.getByRole("dialog", { name });
  }

  public get turnOnCameraButton() {
    return this.button("Turn on camera");
  }

  public get entrySelect() {
    return this.page.getByRole("combobox", { name: "Entry" });
  }

  /** In the capture screen: the shell's check-in bar has the same words. */
  public submitButton(action: "Check In" | "Check Out"): Locator {
    return this.page
      .getByRole("dialog")
      .getByRole("button", { name: action, exact: true });
  }

  public get doneButton() {
    return this.button("Done, back to the search");
  }

  /**
   * Turns the camera on and waits until it is live. A browser that already
   * allows the camera starts it without the button.
   */
  public async cameraLive(action: "Check In" | "Check Out") {
    await expect(async () => {
      if (await this.turnOnCameraButton.isVisible())
        await this.turnOnCameraButton.click();
      await expect(this.submitButton(action)).toBeEnabled({ timeout: 1_000 });
    }).toPass();
  }

  /** Opens `name`, turns the camera on and submits `action`. */
  public async record(name: string, action: "Check In" | "Check Out") {
    await this.person(name).click();
    const capture = this.capture(name);
    await this.cameraLive(action);
    await this.clickAndWaitFor(
      capture.getByRole("button", { name: action, exact: true }),
      "/attendance/check-ins",
    );
  }
}
