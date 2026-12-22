# CM-0069 — Role Management lists Roles by Department

- Status: accepted (2026-12-22, the owner asked for it and chose this layout from three)
- Date: 2026-12-22
- Amends: [CM-0050](CM-0050-role-department.md) §2 (the Department was a badge beside the Role's name)
- Relates to: [CM-0030](CM-0030-users-and-roles.md) (Role Management), [CM-0049](CM-0049-manage-departments.md) (Departments), [CM-0066](CM-0066-duplicate-role-opens-add-role.md) (Add Role filled in from a Role)

## Context

Role Management was one list of every Role by name. A Company with many Roles could not see which belonged together, and adding one to a Department meant picking that Department again on Add Role. The owner asked to see Roles under their Department, with an Add Role on each.

## Decision

1. **A row for each Department, by name, that opens onto its Roles.** Every live Department is listed, one without Roles too, so its first Role can be added there. **No department** comes last, only while a Role is under none.
2. A closed row shows the Department's name, how many Roles it has, and their names. All start closed. **Expand all** and **Collapse all** act on every row. What is open is kept in memory while the app stays open, not in the address or the browser's storage.
3. **Add Role on a Department** opens `/app/staff/roles/new?department=<id>`: the same form with that Department filled in, which the user can change. Add Role at the top of the page still starts with no Department. An id that is not a live Department of the Company starts with none.
4. After Add Role or Edit Role is saved, the list opens the Role's Department and scrolls to the Role. A Role just added is marked **New** until the user leaves the list.
5. **Search** matches a Role's name and description and the Department's name, as before. It shows only the Departments with a match, open.
6. The Department badge on a Role is gone: the Role is under its Department's row. **Default**, **Owner**, the Employee count and the row menu stay.

## Consequences

- No change to the API or the database. The page also reads `GET …/organization/departments`. A viewer who may not (Read on Role Management's `organization.team_members` key alone) sees the Departments their Roles are under, and no empty ones.
- Eight of the eleven default Roles are under no Department (CM-0054, CM-0067), so a new Company's largest group is No department until it files them. Giving them Departments is a separate decision.

## Considered options

- **Departments on the left, the chosen one's Roles on the right.** A second menu beside the sidebar, and a sideways scroll on a phone.
- **A card for each Department.** Every Department at a glance, but no room for descriptions and a long page on a phone.
