# CM-0077 — A password set for someone who comes back works, and Edit says when it does not

- Status: accepted (2026-12-24, the owner asked for it)
- Date: 2026-12-24
- Amends: [CM-0030](CM-0030-users-and-roles.md) §3 (a password never touched any existing account), [CM-0062](CM-0062-office-staff-become-employees.md) §2 (the same rule on the Employee's Sign-in card)
- Relates to: [CM-0053](CM-0053-site-engineers-sign-in-with-mobile.md) (sign-in by mobile), [CM-0009](CM-0009-email-sign-in-while-sms-is-off.md)

## Context

An admin turned on Can sign in for Employees and set a password, and the Employees were told "Incorrect mobile number or password". CM-0030 §3 ignores the password when a User already has the mobile or email, and sends a Join Request instead. Three things made that a dead end:

1. **People the Company removed.** CM-0062 removed every Office Staff sign-in and asked for people to be added again. Their Users stayed, with the Temporary Password from the first time. Every new password was ignored, Set password included, though no one but this Company had ever used the User.
2. **Someone else's email.** An Employee had signed up by themselves with their email and made a Company. The admin's password was ignored because of the email, though they were told to sign in with their mobile, which no User had.
3. **Edit said nothing.** Add Employee and Set password say that the password was ignored. Edit's answer left it out and went back to the list as if it had worked.

## Decision

When an admin sets a first password and a User already has the mobile or email:

| The User found                                                                                                                                                | What happens                                                                                                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Unused, and this Company's own**: `must_change_password` is still set, they are in no Company, and this Company removed a Team Member who signed in as them | They get the new Temporary Password, the Employee's name, and the mobile and email when given. Their sessions end. The Team Member is Active (`team_member.account_reused`). |
| Has **only the email**, and the Employee has a mobile                                                                                                         | That User is not touched. A new User is made with the mobile alone, and the answer says so (`emailTaken: true`).                                                             |
| Any other                                                                                                                                                     | As before: the password is ignored (`passwordIgnored: "existing_account"`) and they get a Join Request.                                                                      |

- The conditions for an unused User are part of the write, so one who joins a Company or chooses a password meanwhile is left alone. A password they chose counts from the moment it is saved, before `must_change_password` is cleared: the credential is then newer than the User.
- Edit Employee answers `passwordIgnored` and `emailTaken` like Add and Set password. When either is set the page stays open and says what happened and what to do.
- While someone else signs in with the Employee's email, the Sign-in card names the mobile alone (`signIn.emailInUse`), and every later Set password answers `emailTaken` too.

## Consequences

- No migration. People who are Joining Pending because of the old rule are put right by **Set password** on their page.
- Someone whose email belongs to another User has two Users: that one, and the one they sign in to this Company with. They do not see both Companies from one sign-in. Before, they could not get in with the password at all.
- Someone who chose their own password, was removed and comes back still gets a Join Request and signs in with that password. If they forgot it and have no email, nobody can reset it until they accept.

- The sign-in is made before the Employee is written, in its own transaction (as `EmployeeSignInHandlers` does for every sign-in). When that write then fails because someone else saved the Employee in the same moment, the sign-in is removed again but the unused User keeps the new Temporary Password. It opens no Company, and saving again sets the password as typed.

## Considered options

- **Deleting the User when its last Team Member is removed:** the audit trail and old records name the User, and one who chose a password may still want it.
- **Using any User who is in no Company again:** someone who signed up and has not made a Company yet would lose their account to whoever typed their mobile.
- **Using a User that another Company made and removed:** that User may hold a verified email, and with it that person's Join Requests elsewhere.
- **Refusing the save instead of explaining it:** the rest of the edit is right, and the Join Request is often what the person needs.
