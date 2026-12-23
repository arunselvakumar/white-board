# CM-0073 — A Role's Employee count opens who is on it

- Status: accepted (2026-12-23, the owner asked for it and chose this layout from two)
- Date: 2026-12-23
- Amends: [CM-0069](CM-0069-roles-grouped-by-department.md) §6 (the Employee count was plain text)
- Relates to: [CM-0055](CM-0055-employees-replace-labours-and-site-engineers.md) (Employees), [CM-0070](CM-0070-an-employee-may-hold-several-roles.md) (several Roles)

## Context

Role Management says how many Employees are on each Role, but not who. To find out, the owner had to open Employees and choose the Role there, while a Role cannot be deleted until everyone on it is moved.

## Decision

1. **The count is a button** on Role Management, and in the line under the title on a Role's page. It opens a panel from the right with the Role's name, its Department and the Employees on it. A Role with none says **No Employees** and opens nothing.
2. **The panel lists everyone the count counts:** those who hold the Role besides their main one, and Inactive ones, each marked. A row shows the photo or initials, name, Employee Id and Projects, and **Main role: …** or **Also …** for someone with several Roles. It opens their Employee page.
3. **Search** finds by name, Employee Id or mobile. The list loads 25 at a time, with **Load more**.
4. **Open in Employees** goes to `/app/staff/employees?roleId=<id>`, the Employees list with that Role chosen. The Role filter there is kept in the address. From Role Management the panel also links to the Role.
5. **Names need Read on Employees** (`masters.labours`), as the Employees list does. Without it the count stays plain text.

## Consequences

- No change to the API or the database: the panel reads `GET …/labour/employees?roleId=<id>`, which already finds people by any of their Roles.
- The panel only shows people. Moving someone to another Role is still done on their own page.

## Considered options

- **Opening the names under the Role's row.** Good for two or three people, but a Role with forty pushes the rest of the page away, and it is a third level to open after the Department and the Role.
- **Names or photos on the row itself.** Every Role's Employees would be read to show the list, and only the first few would fit.
