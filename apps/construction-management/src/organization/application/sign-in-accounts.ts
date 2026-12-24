/**
 * Sign-in accounts in `@repo/auth` that an admin makes or resets for a Team
 * Member (ADR CM-0030 §3, §6, §7). Never touches the password of a User
 * who chose their own before the admin acted.
 */
export type SignInAccounts = {
  /**
   * Makes a User with this password, to be changed at first sign-in. When a
   * User already has the mobile or email (ADR CM-0077): an unused one that
   * `mayReuse` allows gets the password (`reused`); with only the email
   * taken, the new User signs in with the mobile alone (`emailTaken`);
   * otherwise `created` is false and nothing changes.
   */
  createPasswordAccount(
    input: {
      name: string;
      email: string | null;
      phoneNumber: string | null;
      password: string;
    },
    mayReuse: (userId: string) => Promise<boolean>,
  ): Promise<
    | { created: true; userId: string; emailTaken: boolean; reused: boolean }
    | { created: false; userId: string }
  >;
  /**
   * A new password for the User, to be changed at their next sign-in; ends
   * every session they have.
   */
  setTemporaryPassword(userId: string, password: string): Promise<void>;
  /**
   * The mobile (E.164) the User signs in with, for a User only this Company
   * relies on (ADR CM-0053). `in_use` when another User has it.
   */
  changeSignInMobile(
    userId: string,
    phoneNumber: string,
  ): Promise<"changed" | "in_use">;
  /** The Users among `userIds` who also belong to another Company. */
  inOtherCompanies(
    workspaceId: string,
    userIds: readonly string[],
  ): Promise<Set<string>>;
  /** Who signs in with each of these emails, by the email in lower case. */
  usersByEmail(emails: readonly string[]): Promise<Map<string, string>>;
};
