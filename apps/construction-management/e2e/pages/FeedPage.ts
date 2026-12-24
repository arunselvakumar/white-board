import { AppShellPage } from "./AppShellPage";

/** The Feed: what happened in the Company (ADR CM-0080, CM-0082). */
export class FeedPage extends AppShellPage {
  public get url() {
    return "/app/feed";
  }

  /** Every entry on the page, newest first. */
  public get entries() {
    return this.page.getByRole("main").getByRole("listitem");
  }

  public async chooseType(name: string) {
    await this.page
      .getByRole("group", { name: "Type" })
      .getByRole("button", { name, exact: true })
      .click();
  }
}
