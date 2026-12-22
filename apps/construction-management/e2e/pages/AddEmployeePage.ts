import { AppShellPage } from "./AppShellPage";

/**
 * Add Employee: one page of cards, starting on Project and Execution → Labour;
 * "Can sign in" is off until turned on, then Set a password or Invite them
 * (ADR CM-0055, CM-0062).
 */
export class AddEmployeePage extends AppShellPage {
  public get url() {
    return "/app/staff/employees/new";
  }

  public get pageHeading() {
    return this.heading("Add Employee", { level: 1 });
  }

  public get departmentSelect() {
    return this.page.getByRole("combobox", { name: "Department" });
  }

  public get roleSelect() {
    return this.page.getByRole("combobox", { name: "Role" });
  }

  public get mobileField() {
    return this.page.getByRole("textbox", { name: "Mobile" });
  }

  public get canSignInSwitch() {
    return this.page.getByRole("switch", { name: "Can sign in" });
  }

  public get emailField() {
    return this.page.getByRole("textbox", { name: "Email" });
  }

  /** How a new sign-in starts: "Set a password" or "Invite them". */
  public signInMethod(name: "Set a password" | "Invite them") {
    return this.page.getByRole("radio", { name });
  }

  public memberType(name: "Normal" | "Human Resources only") {
    return this.page.getByRole("radio", { name });
  }

  public get passwordField() {
    return this.page.getByLabel("Password", { exact: true });
  }

  public async fill(input: {
    name: string;
    wagePerDay: string;
    joiningDate?: string;
    category?: string;
    /** Both or neither: a Role under the Department. */
    department?: string;
    role?: string;
    /** Without +91, as typed. */
    mobile?: string;
    email?: string;
  }) {
    await this.field("Employee name").fill(input.name);
    if (input.mobile != null) await this.mobileField.fill(input.mobile);
    if (input.email != null) await this.emailField.fill(input.email);
    if (input.joiningDate != null)
      await this.field("Joining date").fill(input.joiningDate);
    if (input.department != null)
      await this.choose("Department", input.department);
    if (input.role != null) await this.choose("Role", input.role);
    await this.field("Wage per day").fill(input.wagePerDay);
    if (input.category != null)
      await this.choose("Labour Category", input.category);
  }

  public get addRoleButton() {
    return this.button("Add another role");
  }

  /** One Role of the card once there are several: "Main role", "Role 2"… */
  public role(name: string) {
    return this.page.getByRole("listitem", { name, exact: true });
  }

  /** Adds a Role besides the main one; `number` counts the main one as 1. */
  public async addRole(
    number: number,
    input: { department: string; role: string },
  ) {
    await this.addRoleButton.click();
    const row = this.role(`Role ${String(number)}`);
    for (const [label, choice] of [
      ["Department", input.department],
      ["Role", input.role],
    ] as const) {
      await row.getByRole("combobox", { name: label }).click();
      await this.page
        .getByRole("option", { name: choice, exact: true })
        .click();
    }
  }

  public get addExperienceButton() {
    return this.button("Add Experience");
  }

  /** One company of the Experience card, from 1. */
  public experience(number: number) {
    return this.page.getByRole("listitem", {
      name: `Experience ${String(number)}`,
      exact: true,
    });
  }

  public async fillExperience(
    number: number,
    input: { company: string; from: string; to: string },
  ) {
    const row = this.experience(number);
    await row
      .getByRole("textbox", { name: "Company name" })
      .fill(input.company);
    await row.getByLabel("Start date").fill(input.from);
    await row.getByLabel("End date").fill(input.to);
  }

  /** Turns "Can sign in" on and types their first password. */
  public async signIn(password: string) {
    await this.canSignInSwitch.click();
    await this.signInMethod("Set a password").click();
    await this.passwordField.fill(password);
  }

  /** Turns "Can sign in" on and invites them by their email. */
  public async invite() {
    await this.canSignInSwitch.click();
    await this.signInMethod("Invite them").click();
  }

  public get saveButton() {
    return this.button("Save");
  }
}
