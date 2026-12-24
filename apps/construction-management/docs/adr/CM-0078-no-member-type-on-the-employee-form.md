# CM-0078 — The Employee form no longer asks for a Member Type

- Status: accepted (2026-12-24, the owner asked for it)
- Date: 2026-12-24
- Amends: [CM-0062](CM-0062-office-staff-become-employees.md) §2 (Member Type on the Sign-in card)
- Relates to: [CM-0030](CM-0030-users-and-roles.md) (access comes from the Role), [CM-0059](CM-0059-menus-follow-the-role.md) (menus follow the Role), [CM-0002](CM-0002-company-workspace-and-mobile-otp.md) (HRMS-only Team Members)

## Context

The Sign-in card asked for a **Member type**: Normal, or Human Resources only. The choice came from the legacy product, where it decided what a person could open. Here the Role decides that (CM-0030), and the menus and the first page follow the Role (CM-0059). What Human Resources only still did:

- took Projects out of the menu and off the person, whatever the Role said. The seed Role **HRMS Staff** has no Projects to begin with;
- left every other menu of the Role in place, so "Human Resources only" on the Admin Role still opened Masters and Settings;
- let them check in for HRMS attendance at office branches only. Someone on no Project has only those anyway;
- counted them on the plan's **HRMS Team Members** instead of its Team Members.

The owner asked what it was for. It was not in use.

## Decision

- Add and Edit Employee do not show Member type. A new sign-in is `normal`. Someone who should see only attendance, leave and salary goes on the **HRMS Staff** Role.
- Edit leaves `memberType` out of the request, and the API keeps the stored one.
- `memberType` stays in the API, the database and the HRMS screens that show it, and so do the plan's HRMS Team Members. Nothing is migrated.

## Consequences

- Everyone who signs in counts as a **Team Member** on the plan: ₹299 a month for an extra one, where an HRMS Team Member is ₹30.
- The screens can no longer make an HRMS Team Member, yet the checkout still sells them as an add-on. **Open, for the owner:** drop the HRMS Team Member from the plan, or count someone as one from their Role (one that opens nothing outside Human Resources). It goes with the plan's prices.

## Considered options

- **Keeping it with a clearer text:** two settings would still decide the same thing, and could disagree.
- **Removing the type everywhere:** it touches the plan's prices, which are the owner's to decide.
- **Setting it from the Role now:** the same question about prices, for a case not in use.
