# CM-0062 — Office Staff become Employees; the Owner is an Employee on the Owner Role

- Status: accepted (2026-12-21, the owner asked for it)
- Date: 2026-12-21
- Number: written as CM-0061; renumbered to CM-0062 when [CM-0061](CM-0061-remove-wings-and-amenities.md) merged first. The comments in this ADR's migrations (`20261221100000_construction_organization_office_staff_become_employees`, `20261221100100_identity_office_staff_memberships`, `20261221100200_construction_labour_owner_employees`) still say CM-0061: migrations are not edited after they are written.
- Supersedes: the **Office Staff** page and the `/api/construction/organization/team-members/…` routes ([CM-0030](CM-0030-users-and-roles.md) §6, [CM-0032](CM-0032-staff-and-salary.md), [CM-0036](CM-0036-one-staff-group-and-site-engineers.md)); "Office Staff" in the Staff menu of [CM-0055](CM-0055-employees-replace-labours-and-site-engineers.md) §5; the mobile-only sign-in of Employees ([CM-0053](CM-0053-site-engineers-sign-in-with-mobile.md), CM-0055 §4); the Team Members section of a Project's Teams page ([CM-0042](CM-0042-project-resources-become-teams.md))
- Amends: [CM-0049](CM-0049-manage-departments.md) (a third system Department), [CM-0030](CM-0030-users-and-roles.md) §5 and [CM-0021](CM-0021-reporting-notifications-backups-product-decisions.md) §10 (the Owner has a Role on their Employee; ownership transfer moves it)
- Amended by: [CM-0077](CM-0077-passwords-for-people-who-come-back.md) (§2: when a password for someone who already has an account is used); [CM-0078](CM-0078-no-member-type-on-the-employee-form.md) (§2: the form no longer asks for a Member Type)
- Relates to: [CM-0050](CM-0050-role-department.md), [CM-0054](CM-0054-hr-default-roles.md), [CM-0059](CM-0059-menus-follow-the-role.md)

## Context

CM-0055 made one **Employee** record for everyone the Company employs on its Projects, and left a second list beside it: **Office Staff** (`/app/staff/office-staff`), the sign-in memberships (Team Members) that have no Employee behind them, the Owner among them. CM-0055 named "letting Office Staff and Employees become one record" a later decision.

The owner called the second list a blunder: everyone who works for the Company, office people and the Owner included, is an Employee. A person who signs in is an Employee whose sign-in is turned on; the Owner is an Employee whose Role is **Owner**.

## Questions the owner answered

| Question                                                                      | Answer                                                                                                                                                                                               |
| ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What happens to the Office Staff that exist (NAC production has some)?        | **Dropped.** Their sign-ins are removed as if an admin had deleted them on Office Staff; the admin adds them again as Employees with Can sign in. The Owner is not dropped: they become an Employee. |
| Which Department is the Owner Role under?                                     | A new system Department, **Management**, in every Company, like Human Resources and Marketing.                                                                                                       |
| Office Staff could be invited by email and sign in with email. And Employees? | **Mobile or email.** An Employee who can sign in uses their mobile, their email, or either; they can be given a password or invited, as Office Staff could.                                          |

## Decision

### 1. One list: Employees

- `/app/staff/office-staff` (list, `/new`, `/<id>`) is removed with **no redirect** (CM-0036's choice); so is the old `/app/masters/team-members/…` redirect that led to it. Human Resources → **Staff** lists **Employees, Vendor, Grades, Role Management**.
- The `/api/construction/organization/team-members/…` routes (list, add, read, update, Role, password, Projects, remove, resend invite, reveal, attendance) are removed. A sign-in is only ever made, changed and removed through its Employee (`/api/construction/labour/employees/…`).
- A Team Member (`construction_organization.team_members`) stays as the sign-in membership: what a person may do (Role), which Projects they see, their Join Request and invitation. Every live Team Member now belongs to exactly one Employee (`employees.team_member_id`). `team_members.employee` is true for every row and is dropped; nothing reads "Office Staff" any more.
- Everything that lists or picks Team Members (store in-charge, Paid To, tasks, hindrances, progress reports, sales, reports, marketing team, HRMS, notifications) keeps reading them: they are the Employees who sign in.
- A Project's **Teams** page loses its **Team Members** section. An Employee's Projects are their sign-in's Projects (CM-0055 §4), set from the Employees section or by Transfer. The Owner sees every Project, as before.
- The Permission Matrix keeps the key `organization.team_members`, labelled **Team Members (sign-ins)**: with Office Staff gone it only opens Role Management for reading (as `organization.roles` does) and the Team Members backup. No Role changes. Retiring the key (moving its Read onto `organization.roles`) is a later change.
- Links that led to Office Staff ("Add person" on the Marketing team, "Add Users" on the HRMS dashboard) lead to **Add Employee**.
- Role Management's counts say how many **Employees** are on each Role. Deleting a Role stays refused while a live Employee is on it (`ROLE_IN_USE`).

### 2. Signing in: mobile or email, a password or an invitation

The Employee's **Sign-in** card (CM-0055 §4) becomes what Office Staff's Add Staff had:

- **Can sign in**, off by default. Turned on, the admin chooses **Set a password** or **Invite them**.
- **Set a password**: they sign in with their mobile or their email (whichever the Employee has; both work when both are set) and that password, which they change the first time. 400 `MEMBER_CONTACT_REQUIRED` when the Employee has neither, `PASSWORD_REQUIRED` without a password. When someone already signs in with that mobile or email they get a Join Request instead (CM-0030 §3), invited by email when there is one.
- **Invite them**: no password. The invitation goes to their email (and by SMS while SMS is on, ADR CM-0009); they show as **Joining Pending** until they accept, and the Employee page has **Share invite link** and **Resend invite**. 400 `MEMBER_EMAIL_REQUIRED` when nothing can carry it.
- **Member Type**, Normal (default) or HRMS, moves from Office Staff to the Sign-in card: an HRMS member uses HRMS only and is counted on the plan's HRMS Team Members (CM-116), a Normal one on its Team Members.
- "Use mobile number as login" (CM-0053) goes: the mobile is a login, not the only one. A new mobile still moves the sign-in with it (CM-0053 §3, 409 `MOBILE_IN_USE` / `MOBILE_LOCKED`).
- **My Profile** changes (name, mobile, email, photo, address, emergency contact) are written to the person's Employee too, so the two never disagree.

### 3. The Management Department and the Owner Role

- **Management** is a third system Department in every Company (`SYSTEM_DEPARTMENT_NAMES`): it cannot be renamed or deleted. A Company that already has a live Department of that name (any case) keeps it, marked system.
- **Owner** is a system Role under Management in every Company (`roles.is_owner`, one live per Company). It cannot be renamed, moved to another Department, given cells, or deleted; Role Management shows it with "The Owner can do everything" in place of the matrix. A Company that already has a live Role named Owner keeps it, renamed **Owner (renamed)**.
- The Owner Role is held by exactly one Employee: the Owner's. It is never offered on the Employee form, in the Excel import (400 `OWNER_ROLE`), or anywhere a Role is picked; only ownership transfer moves it.
- Access is unchanged: the Owner can do everything because they are the Owner (`isOwner`, `@repo/auth` role `owner`), not because of the Role's cells. Their Team Member keeps no Role (`role_id` null), as before.

### 4. The Owner's Employee

- Creating a Company makes the Owner's Employee with their sign-in, in the same transaction as the Company: their name, mobile and email; Role Owner; joining date the day the Company was made; a monthly wage of ₹0, no overtime, 8 hours a day, Sunday off. An admin fills in the rest.
- Only the Owner edits the Owner's Employee (403 `OWNER_EMPLOYEE` for anyone else). It cannot be deleted, made Inactive, have its sign-in turned off, its Role changed, or a password set (the Owner changes their own). It can be put on Projects and transferred like anyone, and is on attendance and wage lists like every active Employee.
- **Transfer ownership** (CM-0021 §10) offers the Employees who sign in, are active and have joined. It moves the Owner Role to the new Owner's Employee and gives the old Owner's Employee the Role their sign-in gets (Admin, or the Role made for them), in the same transaction.

### 5. The data (migrations)

One migration per schema (ADR-0030), each writing audit events:

1. `construction_organization_office_staff_become_employees`: every Company gets Management (or its own Management, marked system) and the Owner Role. Every live Team Member who is neither the Owner nor an Employee's sign-in — Active, Joining Pending, Rejected or Left — is removed (`deleted_at`), with a `team_member.removed_office_staff` audit event holding their name, mobile, email and Role. Their Projects, HRMS records, salary slips, payments and history stay, as after an admin's delete, and show their saved names or "Removed member". `team_members.employee` is dropped.
2. `identity_office_staff_memberships`: the `@repo/auth` membership of each removed member's User in that Company is deleted, so they no longer reach it; their account and their other Companies are untouched. Open invitations of removed members expire with their token.
3. `construction_labour_owner_employees`: every Company's Owner gets an Employee on the Owner Role, linked to their sign-in. When a live Employee of that Company without a sign-in has the Owner's mobile (for example from an import), that Employee becomes the Owner's instead of a second one being made.

## Consequences

- Office Staff that existed must be added again as Employees with Can sign in. People who had a password keep their account; adding them again with the same mobile or email sends them a Join Request.
- HRMS records (salary set-up, leave, attendance, salary slips) of a removed member stay under their old membership and do not come back when they are added again as an Employee.
- The Owner appears on Employees, Teams pickers and attendance lists like everyone else.
- Every Team Member is an Employee, so a later change can make Employees without a sign-in visible to HRMS.

## Considered options

- **Turn each Office Staff member into an Employee:** keeps sign-ins working, but the owner chose to start clean and add people again.
- **Owner Role with every cell set:** would make access depend on a Role an admin could see as editable; the Owner keeps their own rule and the Role is a label that cannot change.
- **Owner Role under no Department:** rejected by the owner in favour of Management.
- **Keep mobile-only sign-in:** office people who use email would have lost their way in.
