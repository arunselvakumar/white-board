import { BasePage } from "./BasePage";

export class SignInPage extends BasePage {
  public get url() {
    return "/sign-in";
  }

  public get pageHeading() {
    return this.heading("Sign in");
  }

  public get identifierField() {
    return this.page.getByRole("textbox", { name: "Email or mobile number" });
  }

  public get passwordField() {
    return this.page.getByRole("textbox", { name: "Password" });
  }

  public get forgotPasswordLink() {
    return this.link("Forgot password?");
  }

  public get formAlert() {
    return this.page.getByRole("alert").filter({ hasText: /\S/ });
  }

  public async signIn(identifier: string, password: string) {
    await this.identifierField.fill(identifier);
    await this.passwordField.fill(password);
    await this.button("Sign in").click();
  }
}
