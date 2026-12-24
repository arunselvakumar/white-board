import { AppShellPage } from "./AppShellPage";

/** The Feed: what happened on every Project (ADR CM-0080). */
export class FeedPage extends AppShellPage {
  public get url() {
    return "/app/feed";
  }

  /** Every entry on the page, newest first. */
  public get entries() {
    return this.page.getByRole("main").getByRole("listitem");
  }

  public async chooseType(name: string) {
    await this.page.getByRole("combobox", { name: "Type" }).click();
    await this.page.getByRole("option", { name, exact: true }).click();
  }
}
