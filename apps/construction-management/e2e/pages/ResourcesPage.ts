import { ProjectPage } from "./ProjectPage";

type Party = "Contractors" | "Suppliers" | "Vendors";

/** A Project's Teams, in tabs (ADR CM-0067). */
export class ResourcesPage extends ProjectPage {
  public get url() {
    return `${this.base}/teams`;
  }

  /** Employees, Contractors, Suppliers or Vendors. */
  public tab(name: "Employees" | Party) {
    return this.page
      .getByRole("tablist", { name: "Teams" })
      .getByRole("tab", { name: new RegExp(`^${name} ?\\d+$`) });
  }

  /** All, a Role's name, or Other. */
  public roleTab(name: string) {
    return this.page
      .getByRole("tablist", { name: "Employees by Role" })
      .getByRole("tab", { name: new RegExp(`^${name} ?\\d+$`) });
  }

  /** The open tab's list: "Employees" under All, else the Role or party. */
  public section(name: string) {
    return this.page.getByRole("region", { name, exact: true });
  }

  public editButton(name: Party) {
    return this.button(`Edit ${name}`);
  }

  /** Opens a party tab, ticks one in its Edit dialog and saves. */
  public async assign(section: Party, name: string) {
    await this.tab(section).click();
    await this.editButton(section).click();
    await this.dialog.getByRole("checkbox", { name: new RegExp(name) }).check();
    await this.dialog.getByRole("button", { name: /Save/ }).click();
    await this.dialog.waitFor({ state: "hidden" });
  }

  /** Opens a Role's tab, or All, ticks Employees in its Add dialog and saves them from today. */
  public async addEmployees(names: string[], remark?: string, role?: string) {
    await this.roleTab(role ?? "All").click();
    await this.button(`Add ${role ?? "Employees"}`).click();
    for (const name of names)
      await this.dialog
        .getByRole("checkbox", { name: new RegExp(name) })
        .check();
    if (remark != null) await this.dialog.getByLabel(/Remark/).fill(remark);
    await this.dialog
      .getByRole("button", {
        name:
          names.length > 1 ? `Add ${String(names.length)} Employees` : "Add",
        exact: true,
      })
      .click();
    await this.dialog.waitFor({ state: "hidden" });
  }
}
