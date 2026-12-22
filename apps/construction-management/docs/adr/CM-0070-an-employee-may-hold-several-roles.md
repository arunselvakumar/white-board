# CM-0070 — An Employee may hold several Roles

- Status: accepted (2026-12-22, a client asked for it and the owner approved this design)
- Date: 2026-12-22
- Amends: [CM-0030](CM-0030-users-and-roles.md) §1 (a User had one Role), [CM-0055](CM-0055-employees-replace-labours-and-site-engineers.md) §2 (an Employee had one Role), [CM-0067](CM-0067-teams-tab-per-role.md) §3 (an Employee was under one tab)
- Relates to: [CM-0050](CM-0050-role-department.md) (a Role is under one Department or none), [CM-0062](CM-0062-office-staff-become-employees.md) (the Owner Role; the sign-in follows the Employee)

## Context

On small sites one person does several jobs: the Safety Engineer is the Site Engineer too, in another Department. An Employee had one Role, so the Company either made a Role for each mix or left half of what the person does out of the app. One client is live, and everyone they have must keep the Role and the access they have now.

## Decision

1. **An Employee has a main Role, and may hold others besides it**, from any Departments. The main Role is the one they had: `role_id` stays as it is, on the Employee and on their sign-in. The others are `additional_role_ids`, an ordered list on both, empty by default, each once and never the main one (a check constraint).
2. **What they may do is everything any of their Roles allows**, on all their Projects. A Role only adds; a narrower one takes nothing away. The same holds for notifications and for Back-dated Entry's override Roles.
3. **Who may give Roles is unchanged, for each Role given**: the giver must hold every cell of it (403 `CANNOT_GRANT`), nobody changes their own Roles (403 `OWN_ROLE`), and nobody is given the Owner Role (400 `OWNER_ROLE`). A Role the person already holds is not given again. The Owner's Employee holds the Owner Role alone; a new Owner's other Roles go with their main one.
4. **They are found under every Role and Department they are in**: the Employees list and export, the attendance list's Department filter, and a Project's Teams, where they are under the tab of each of their Roles and count once in All. Other is those with no Role under Project and Execution.
5. **Where there is room for one Role, the main one is shown**: attendance, check-in, activity and reports. The Employees export and the backup have an Other Roles column.
6. **A Role is in use while anyone holds it**, main or not, so it cannot be deleted (409 `ROLE_IN_USE`).
7. **The form** starts with one Department and Role, as before. **Add another role** adds a Department and Role with a remove button; the first is then marked Main role. The import sets the main Role only.
8. Wage, Grade, attendance and Projects belong to the Employee, not to a Role: several Roles never pay or mark anyone twice.

## Consequences

- No data is copied. The migrations add an empty column with a default, so the version of the app still running while they are applied reads and writes as before.
- One person can now hold both halves of a check a Company splits between two Roles, such as entering a Purchase Order and approving it. The app does not stop it; the admin who gives the second Role decides.
- Reading access takes one more query, since the list of Roles is not a relation.

## Considered options

- **A table of Employee and Role, replacing `role_id`.** Every existing Role would have to be copied over and the old column kept in step during the deploy, for the same result. It would also need its own mark for the main one.
- **A Role for each mix** ("Safety and Site Engineer"). Works today, but the list grows with every pair, and nobody is found under either Role.
- **Roles for each Project** (Safety Engineer here, Site Engineer there). More exact, but every access check, and everything that is not on a Project, would need to know which Role applies. The owner chose Roles that apply on all their Projects.
- **Departments chosen separately from Roles.** A Role is already under a Department; two answers could disagree.
