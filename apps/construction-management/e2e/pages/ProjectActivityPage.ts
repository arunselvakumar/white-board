import type { Locator } from "@playwright/test";

import { ProjectPage } from "./ProjectPage";

/** A Project's Activity: the Feed for this one Project (ADR CM-0082). */
export class ProjectActivityPage extends ProjectPage {
  public get url() {
    return `${this.base}/activity`;
  }

  /** The entries of one day, by its heading ("Today", "Yesterday", a date). */
  public day(name: string) {
    return this.page.getByRole("region", { name });
  }

  public async comment(entry: Locator, body: string) {
    await entry.getByRole("button", { name: /^Comment/ }).click();
    await entry.getByRole("textbox", { name: "Write a comment" }).fill(body);
    await entry.getByRole("button", { name: "Post" }).click();
  }
}
