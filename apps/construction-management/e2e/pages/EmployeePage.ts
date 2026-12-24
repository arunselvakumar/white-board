import { AppShellPage } from "./AppShellPage";

/** One Employee's page: the Details, Attendance and Activity tabs. */
export class EmployeePage extends AppShellPage {
  constructor(
    page: ConstructorParameters<typeof AppShellPage>[0],
    private readonly employeeId: string,
  ) {
    super(page);
  }

  public get url() {
    return `/app/staff/employees/${this.employeeId}`;
  }

  public tab(name: "Details" | "Attendance" | "Activity") {
    return this.page.getByRole("tab", { name });
  }

  /** The header line: Role, Projects, sign-in status and Inactive. */
  public get summary() {
    return this.page.getByRole("main").getByRole("paragraph").first();
  }

  /** The photo itself, once there is one. */
  public get openPhotoButton() {
    return this.button("Open the photo");
  }

  public get roleSelect() {
    return this.page.getByRole("combobox", { name: "Role" });
  }

  public memberType(name: "Normal" | "Human Resources only") {
    return this.page.getByRole("radio", { name });
  }

  public get canSignInSwitch() {
    return this.page.getByRole("switch", { name: "Can sign in" });
  }

  public get setPasswordButton() {
    return this.button("Set password");
  }

  /** What an active Employee signs in with, on the Sign-in card. */
  public get signInStatus() {
    return this.page.getByText(/^They sign in with/);
  }

  /** What became of a password that does not work as typed (ADR CM-0077). */
  public get passwordAlert() {
    return this.page.getByRole("alert").filter({ hasText: /password/i });
  }

  public get shareInviteButton() {
    return this.button("Share invite link");
  }

  public get resendInviteButton() {
    return this.button("Resend invite");
  }

  /** The entries of one day, by its heading ("Today", "Yesterday", a date). */
  public day(name: string) {
    return this.page.getByRole("region", { name });
  }
}
