import { AppShellPage } from "./AppShellPage";

export class RolesPage extends AppShellPage {
  public get url() {
    return "/app/staff/roles";
  }

  public get pageHeading() {
    return this.heading("Role Management", { level: 1 });
  }

  public get addRoleLink() {
    return this.link("Add Role");
  }

  /** The Roles of every open Department (ADR CM-0069). */
  public get roles() {
    return this.page
      .getByRole("list", { name: / Roles$/ })
      .getByRole("listitem");
  }

  /** A Department's section, or "No department". */
  public department(name: string) {
    return this.page.getByRole("region", { name, exact: true });
  }

  /** The row that opens a Department onto its Roles. */
  public departmentToggle(name: string) {
    return this.department(name).getByRole("button", { name: /\d+ Roles?$/ });
  }

  public departmentAddRoleLink(name: string) {
    return this.department(name).getByRole("link", {
      name: `Add Role under ${name}`,
    });
  }

  public get searchField() {
    return this.page.getByRole("searchbox", { name: "Search Roles" });
  }

  /** The count on a Role's row that lists who is on it (ADR CM-0073). */
  public employeeCountButton(roleName: string) {
    return this.page.getByRole("button", {
      name: new RegExp(`^\\d+ Employees? on ${roleName}$`),
    });
  }

  /** The panel that lists who is on a Role. */
  public employeesPanel(roleName: string) {
    return this.page.getByRole("dialog", { name: roleName });
  }

  public role(name: string) {
    return this.roles.filter({
      has: this.page.getByRole("link", { name, exact: true }),
    });
  }
}
