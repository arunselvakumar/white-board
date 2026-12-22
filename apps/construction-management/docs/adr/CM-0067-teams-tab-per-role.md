# CM-0067 — A Project's Teams is in tabs, with one for each Role under Project and Execution

- Status: accepted (2026-12-22, the owner asked for it)
- Date: 2026-12-22
- Replaces: [CM-0063](CM-0063-site-engineers-section-on-teams.md) §1–3 (the Site Engineers and Employees sections, and their `section` parameter)
- Amends: [CM-0054](CM-0054-hr-default-roles.md) §1–2 (Site Engineer started under Human Resources), [CM-0065](CM-0065-labour-under-project-and-execution.md) §2 (it stayed there)
- Relates to: [CM-0050](CM-0050-role-department.md) (a Role is under one Department or none), [CM-0055](CM-0055-employees-replace-labours-and-site-engineers.md) (an Employee has one Role), [CM-0042](CM-0042-project-resources-become-teams.md) (Teams)
- Amended by: [CM-0070](CM-0070-an-employee-may-hold-several-roles.md) (§3: someone with several Roles is under each of their tabs)
- Numbering: CM-0066 is taken by the Duplicate Role work in progress on another branch.

## Context

A Project's Teams was one long page: Site Engineers, Employees (50 a page), then Contractors, Suppliers and Vendors below them. A Project may have hundreds of Labours, so the parties below were hard to reach. CM-0063 also picked out one Role, Site Engineer, by name. The owner asked for tabs, and for them to follow the Company: every Role it has under **Project and Execution** (Labour, Site Engineer, a Safety Engineer or Site Supervisor it added) is a tab, with no Role named in the code.

## Decision

### 1. Two levels of tabs

- Teams has four tabs, each with its count: **Employees** (first), **Contractors**, **Suppliers** and **Vendors**.
- Under Employees is a second row: **All**, then a tab for each live Role under Project and Execution by name, then **Other**.
  - A Role has its tab with nobody on it too (0), so the first person can be added there.
  - The tab is the Role's name as the Company wrote it, not a plural.
  - **Other** holds the Employees here on any other Role (Store Keeper, Accountant, the Owner). It shows only while there is someone in it.
- The tabs are kept in the address: `?tab=contractors`, `?role=<Role id>` or `?role=other`. A Role that is no longer a tab opens All.
- On a wide screen the Role row wraps; on a phone both rows scroll sideways.

### 2. Each tab's list

- As before: search by name, Employee Id or mobile, 50 a page, **Transfer to another Project** and **Remove from Project** on a row. A **Labour Category** filter shows when anyone in the tab has a category.
- **Add** on a Role's tab offers only active Employees on that Role who are not on the Project; on All, everyone's.
- Contractors, Suppliers and Vendors gain a search by name and by the row's second line.
- Who may do what is unchanged.

### 3. The tabs follow the Role's Department

- Adding, renaming, moving or deleting a Role in Role Management changes the tabs of every Project at once. Nobody leaves a Project, and no access changes: a Department grants nothing (CM-0050).
- An Employee has one Role in the Company, so they are under the same tab on every Project.

### 4. Site Engineer starts under Project and Execution

- `seeds/roles.json` (version 6) puts the default **Site Engineer** Role there. Vendor stays under Human Resources.
- Migration `construction_organization_site_engineer_department` moves it in every existing Company **only while it is under Human Resources** (`role.updated`, `departmentId`). One an admin moved elsewhere, or to none, stays. It touches only `construction_organization` (ADR-0030) and is safe to run twice.
- The other default Roles stay as they are; a Company puts Project Manager, Quality Control and so on under Project and Execution itself if it wants their tabs.

### 5. API

- `GET …/projects/{id}/resources`: `employees` is `{ total, labourCategories, roles, other }`. `roles` lists every tab `{ id, name, total, labourCategories }`; `other` is `{ total, labourCategories }`; a Labour Category is `{ id, name, total }`. `siteEngineers` is gone.
- `GET …/resources/employees` and `…/employees/options` take `role` (a Role's id, or `other`) and `labourCategoryId` in place of `section`. Left out, they list every Employee.
- Adding and removing stay the same routes.

## Consequences

- One grouped count of the Project's Employees by Role and Labour Category gives every number on the tabs and in the filter.
- An Employee's page, the Employees list's Department filter and the Excel import and export show Project and Execution for a Site Engineer. An import sheet that says Human Resources → Site Engineer is refused; the template is filled from the Company's own Roles.
- The Project's attendance sheet, Check-In and reports still list every Employee together.

## Considered options

- **One row of tabs** (every Role, then Contractors, Suppliers, Vendors). One click fewer, but the row grows with the Company's Roles and pushes the parties off it.
- **Fixed Site Engineers and Labour tabs.** Rejected by the owner: which Roles work on site is the Company's to say.
- **Tabs only for Roles with someone on the Project.** A shorter row, but nowhere to add the first Safety Engineer.
- **Moving Project Manager, Quality Control and Structural Engineer too.** Left to each Company.
