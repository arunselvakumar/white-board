import { AppShellPage } from "./AppShellPage";

/** The Company's Grades and the Levels in each (ADR CM-0056). */
export class GradesPage extends AppShellPage {
  public get url() {
    return "/app/staff/grades";
  }

  public get pageHeading() {
    return this.heading("Grades", { level: 1 });
  }

  /** Grades by their row text; Levels are lists of their own inside. */
  public get grades() {
    return this.page
      .getByRole("list", { name: "Grades", exact: true })
      .locator("> li");
  }

  public grade(name: string) {
    return this.grades.filter({ hasText: name });
  }

  public levelsOf(name: string) {
    return this.page
      .getByRole("list", { name: `Levels of ${name}`, exact: true })
      .getByRole("listitem");
  }

  public get addStandardButton() {
    return this.button("Add standard grades");
  }
}
