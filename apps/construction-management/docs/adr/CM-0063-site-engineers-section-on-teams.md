# CM-0063 — A Project's Teams lists its Site Engineers on their own

- Status: accepted (2026-12-21, the owner asked for it); §1–3 replaced by [CM-0067](CM-0067-teams-tab-per-role.md) (a tab for each Role under Project and Execution)
- Date: 2026-12-21
- Amends: [CM-0055](CM-0055-employees-replace-labours-and-site-engineers.md) §5 (one Employees section on a Project's Teams), [CM-0042](CM-0042-project-resources-become-teams.md) (the Teams sections)
- Relates to: [CM-0037](CM-0037-site-engineer-page-sign-in-and-default-roles.md) (the default Site Engineer Role keeps its name), [CM-0062](CM-0062-office-staff-become-employees.md) §1 (an Employee's Projects are their sign-in's), [CM-0059](CM-0059-menus-follow-the-role.md) (menus follow the Role)

## Context

Since CM-0055 a Project's **Teams** page has one **Employees** section. Labour and Site Engineers are both Employees, so the owner adds a Site Engineer through the same **Add Employees** dialog as Labour, in one list of everyone on the Project. The owner asked for a separate section to add the Site Engineers of a Project, like the sections for Contractors, Suppliers and Vendors. A Project can have several Site Engineers, and a Site Engineer can be on several Projects.

The owner also stated how access must work. A Site Engineer on a Project may open that Project, and only the screens their Role allows. They do not see every Project as the Owner does, only the Projects they are on. Labour is the same. That is what the app already does (CM-0055 §4, CM-0062 §1): an Employee's Projects are their sign-in's Projects (`team_member_projects`), a non-Owner sees and opens only those Projects (404 `PROJECT_NOT_FOUND` for any other), and the Role's Permission Matrix decides the screens and actions (CM-0030, CM-0059). This ADR does not change it.

## Decision

### 1. Two Employee sections: Site Engineers, then Employees

- A Project's Teams shows **Site Engineers** first, then **Employees**, then Contractors, Suppliers and Vendors.
- **Site Engineers** lists the Employees on the Project whose Role is the Company's default **Site Engineer** Role. **Employees** lists everyone else on the Project: Labour, the Owner's Employee and every other Role.
- Each section works as the Employees section did: a count, search by name, Employee Id or mobile, 50 a page, a row menu with **Transfer to another Project** and **Remove from Project**. **Add Site Engineers** offers only active Site Engineers not on the Project. **Add Employees** offers only active Employees on other Roles.
- Who may do what is unchanged: Project menu Update to add and remove, Employees Read (`masters.labours`) for the pickers and the Employee pages, and `labour.labour` Transfer.
- Add Project's second step reads "Choose the Site Engineers, Employees, Contractors, Suppliers and Vendors on this Project."

### 2. A Site Engineer is an Employee on the default Site Engineer Role

- The Role is the seeded one (`roles.is_seed` and name **Site Engineer**). It cannot be renamed or deleted (CM-0037), so the app can find it by name, as it already does for sign-ins.
- A Role the Company made, even one named like "Senior Site Engineer", is not a Site Engineer here. Its Employees are under **Employees**.
- An Employee moves between the sections when their Role changes. Their Projects, attendance and history stay the same, because the sections are views of one Employee record.

### 3. API

- `GET …/projects/{id}/resources/employees` and `…/employees/options` take an optional `section`. `site_engineers` lists the Site Engineers. `others` lists everyone else. Left out, they list every Employee, as before. Any other value is 400 `VALIDATION_ERROR`.
- `GET …/projects/{id}/resources` adds `siteEngineers: { total }`. `employees.total` still counts every Employee on the Project.
- Adding and removing stay the same routes (`POST …/employees`, `POST …/employees/{employeeId}/remove`). A section is only a filter for reading.

## Consequences

- No migration and no new table: the section comes from the Employee's Role.
- A Company that gives its site engineers a Role of its own sees them under **Employees**. Moving them to the default Site Engineer Role (and duplicating its matrix if needed) puts them under **Site Engineers**.
- The Project's attendance sheet, Check-In and reports still list every Employee together.

## Considered options

- **A separate Site Engineer assignment per Project, apart from the Employee's Projects.** This would let someone be a Site Engineer on one Project and Labour on another. But it would bring back a second record that CM-0055 removed, and two lists of Projects that could disagree with the sign-in's. Not chosen.
- **A "Site Engineer" flag on Roles, so a Company's own Roles can count.** This is more flexible, but it needs a migration and a new field on Role Management for a case the owner has not asked for. It can be added later without changing the API.
- **Name the second section Labour.** It also holds the Owner, Store Keepers, Accountants and every other Role, so **Employees** stays its name.
