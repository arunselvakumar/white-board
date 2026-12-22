# CM-0065 — The default Labour Role is under a new system Department, Project and Execution

- Status: accepted (2026-12-21, the owner asked for it); §2 amended by [CM-0067](CM-0067-teams-tab-per-role.md) (Site Engineer is under it too)
- Date: 2026-12-21
- Amends: [CM-0054](CM-0054-hr-default-roles.md) §1–2 (Labour started under Human Resources), [CM-0055](CM-0055-employees-replace-labours-and-site-engineers.md) §2 (Add Employee started on Human Resources → Labour)
- Relates to: [CM-0049](CM-0049-manage-departments.md) (system Departments), [CM-0050](CM-0050-role-department.md) (a Role is under one Department or none), [CM-0062](CM-0062-office-staff-become-employees.md) §3 (Management, the last system Department added)

## Context

Since CM-0054 the default **Labour** Role is under **Human Resources**, next to Site Engineer and Vendor. Labours work on the Projects, not in the office's people team; the owner asked for them to be under **Project and Execution** instead. No Company has such a Department yet.

## Decision

### 1. Project and Execution is a system Department

- **Project and Execution** is a fourth system Department in every Company (`SYSTEM_DEPARTMENT_NAMES`), after Human Resources, Marketing and Management: it cannot be renamed or deleted. A Company that already has a live Department of that name (any case) keeps it, marked system.
- Like Management, it is not one of the Departments menu's pages (CM-0046): it is a name Roles are under. It shows in Manage Departments with the System badge, and in the Employee form's Department dropdown.

### 2. Labour is under it

- `seeds/roles.json` (version 5) puts **Labour** under Project and Execution. Site Engineer and Vendor stay under Human Resources.
- **Add Employee** starts on **Project and Execution → Labour**. It starts blank when the Company renamed the Labour Role or moved it to another Department, as before.
- An Employee's Department is read from their Role (CM-0055 §2), so every Employee on Labour shows Project and Execution: on their page ("Labour · Project and Execution"), in the list's Department filter and in the Excel export. The import template's example Department is now Project and Execution. A blank Role still imports as Labour.

### 3. The backfill (migration `construction_organization_project_and_execution`)

In every existing Company:

- Project and Execution is added (`department.created`), or the Company's own Department of that name is marked system (`department.renamed`, `isSystem` false → true).
- The default Labour Role (`is_seed`, named Labour) moves to Project and Execution **only while it is under Human Resources** (`role.updated`, `departmentId`). A Labour Role an admin already moved to another Department, or a Role named Labour the Company made itself, stays where it is.

The migration touches only `construction_organization` (ADR-0030) and is safe to run twice.

## Consequences

- Role Management lists Labour under Project and Execution; its access (no cells) is unchanged.
- Human Resources keeps Site Engineer and Vendor. The Vendor form's Role assignment card (CM-0054 §3) still shows Human Resources → Vendor.
- A Company that kept Labour under another Department, or made its own Labour Role, opens Add Employee with no Role chosen, as it did before.

## Considered options

- **Rename Human Resources:** it is a system Department that also holds Site Engineer, Vendor and HRMS; only Labour was to move.
- **A Company-made Department:** each Company would have to add it, and the seed could not rely on it being there.
