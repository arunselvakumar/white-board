# CM-0059 — Every menu shows only what the Role opens

- Status: accepted (2026-12-20, the owner asked for it)
- Date: 2026-12-20
- Amends: [CM-0034](CM-0034-hr-main-menu.md) and [CM-0046](CM-0046-departments-menu.md) (Human Resources no longer shows for everyone), [CM-0020](CM-0020-project-sidebar-menu.md) §2 and §3 (nothing is offered before access is known), [CM-0039](CM-0039-full-page-menu-layout.md) §6 (where sign-in lands), [CM-0003](CM-0003-permission-matrix.md) (the Master Records menu is gone)
- Relates to: [CM-0030](CM-0030-users-and-roles.md) (Roles), [CM-0040](CM-0040-marketing-context-role-and-own-entries.md) §1 (Marketing already worked this way)

## Context

The main menu checked the Role for the Dashboard, Marketing, Manage Departments and the Staff and Role pages. Everything else showed to everyone: Projects, Workspace and its five pages, all seventeen Masters, Settings, Employees, Vendor, Grades and all of HRMS. CM-0034 chose that ("shows for everyone, like Masters; each page keeps its own permission check"). The routes refused the read, so no data leaked, but people were offered pages they could not open.

It got worse after the click. Most of those pages answered "Couldn't load this page. Please try again." Sign-in always landed on Projects, so the default Marketing Role, which has no Projects, started on that error.

## Questions the owner answered

| Question                                                 | Answer                                                                                    |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| What happens to menu items a Role can't open?            | **Hide them.**                                                                            |
| Where does someone land when their Role has no Projects? | **The first page they can open.** With none, a page that says to ask the Owner.           |
| What should the Master Records permission do?            | **Remove it.** Masters shows when the Role opens at least one list, and only those lists. |
| Fix everything in one go, or the main menu first?        | **Everything.**                                                                           |

## Decision

### 1. Each entry says what it needs, and one function answers

- Every entry in `staff-nav`, `hrms-nav`, `marketing-nav`, `masters-nav`, `workspace-nav` and `settings-nav` has a required `needs`: a flag on a Permission Matrix menu, any or all of several, or "owner". It is the same check the entry's page or its first read makes. An entry without one does not compile.
- `opens(access, need)` (`lib/menu-access.ts`) is the only place that decides. The sidebar, the full-page menu, the menu search, the Departments, Human Resources, Workspace, Masters and Settings pages and the HRMS tabs all use it.
- An area with no entry left goes too. Departments goes when neither department opens and the Role cannot manage departments.
- Role Management also shows with Office Staff View, because its page opens for whoever gives Staff their Roles (CM-0030).
- Company and Backup & export under Settings are the Owner's, so only the Owner sees their cards.
- The menus are still only a hint. Every page and route keeps its own check.

### 2. Landing

Sign-in still goes to Projects. A Role without Projects goes on to the first page in its own menu: Marketing's Dashboard for the Marketing Role. An HRMS Team Member still lands on HRMS, and never has Projects in the menu, because they cannot be on one (CM-0002). A Role that opens nothing lands on `/app/no-access`, which says to ask the Owner.

A section with several pages (HRMS → Configuration, a Project's Materials and Equipment) opens on the first one the viewer may read, not always the same one.

### 3. A page the Role does not open says so

A read refused with `PERMISSION_DENIED` shows "You don't have access to this page", not "Couldn't load this page", on every page.

### 4. Inside a Project

- The menu is empty (loading rows) until the Project's home is read. If that fails it says so and offers Try again. It never falls back to every module.
- A submenu shows a loading row until the tabs are known, then only the viewer's tabs.
- A module that is a set of tabs (Payments, Materials, Equipment) shows exactly when one of its tabs opens. Before, the Accountant could read Purchase Orders and Goods Received but had no Materials module, and a Role with only Attendance had an empty Payments module. A unit test compares each module with its tabs.
- **Payments** (`finance.payments`) and **Manage Materials** (`procurement.manage_materials`) no longer decide whether the module shows. Payments still opens the money figures on the Project Dashboard, and Manage Materials the Material picker.

### 5. A changed Role reaches the menu

Routes already read the Role on every request (CM-0030), but the sidebar kept what it had until a reload. `GET …/organization/me/menu-access` returns what the caller's own Role opens. The menus read it again when the User comes back to the tab after a minute or more, and at once when a page answers that they have no access.

### 6. Master Records is gone from the Permission Matrix

Nothing ever read it. Grants already stored are ignored (`PermissionSet` drops menus it does not know) and go the next time the Role is saved, so there is no migration and nobody's access changes.

## Consequences

- People see shorter menus after this ships. Nobody loses a page they could open before.
- Every module of a Project still needs Project View first. A Role with Attendance but not Project has no way into a Project, and its menu has no Projects. Giving Project View is the fix.
- A new menu entry needs its `needs`; a unit test checks that the Permission Matrix can grant it.

## Alternatives rejected

- **Show the entries locked:** tells people what exists, but most Roles would see more locks than links. The owner chose to hide them.
- **Make Master Records the switch for Masters:** Roles that can read a list today would lose it from the menu.
- **A page-by-page list of permissions beside the menus:** a second list to forget. The need sits on the entry itself.
