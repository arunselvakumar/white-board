# CM-0072 — A Role switches departments on and off

- Status: accepted (2026-12-22, the owner asked for it)
- Date: 2026-12-22
- Amends: [CM-0003](CM-0003-permission-matrix.md) (a cell counts only while its department is on), [CM-0034](CM-0034-hr-main-menu.md) and [CM-0046](CM-0046-departments-menu.md) (the group "HRMS" is now "Attendance, leave and salary")
- Relates to: [CM-0059](CM-0059-menus-follow-the-role.md), [CM-0070](CM-0070-an-employee-may-hold-several-roles.md), [CM-0071](CM-0071-all-employees-needs-both-attendance-menus.md)

## Context

The Permission Matrix listed Human Resources, HRMS and Marketing as three groups among nine, though the menu has them under Departments. To hide Human Resources the owner had to find and clear every tick in two groups, and one missed tick kept the whole department in the menu.

## Decision

1. **A Departments section** sits after Project Management in the matrix. It holds Human Resources (Staff; Attendance, leave and salary), Marketing, and **Manage Departments**, which leaves Others.
2. **Each department has a switch.** Off, the Role gives nothing in that department whatever is ticked: no menu, pages, API, notifications, or place in the Marketing team. The ticks are kept and work again when it is switched on. A Role stores the departments it has **off** (`roles.off_departments`), so every Role that existed keeps its access.
3. **The switch is applied to each Role before Roles add up** (CM-0070). Someone with several Roles sees a department when any one of them has it on, with the ticks of those Roles only.
4. **`src/shared-kernel/access/departments.ts` says what is behind a switch,** by matrix category. Every reader of stored cells applies it: `loadMemberAccess`, `notificationRecipients`, `teamMembersHolding` and `Role.access`.
5. **Grant rules.** Switching a department gives or takes its ticked cells, so a Member needs to hold them (403 `CANNOT_GRANT`). The API takes and returns `offDepartments`; an update without it keeps the Role's.
6. **On the form,** a department with nothing ticked shows as off (it is saved as off only when someone switched it off), a department on with no screen to open says it is still hidden, and **What this Role sees** shows the main menu the ticks give, built by the menu's own rules (CM-0059). Tables show only the flags their menus use.
7. **"HRMS" leaves the screens.** The area is Human Resources and its group is Attendance, leave and salary. Keys (`hrms.*`), addresses (`/app/hrms`), the default Role **HRMS Staff** and the plan's **HRMS Team Members** keep their names.

## Consequences

- Attendance inside a Project is under Project Management and is not affected.
- With Human Resources off, a Project's Teams page cannot offer Employees or Vendors to add, because it reads those lists.
- Management, Project and Execution, and departments a Company adds have no screens, so they have no switch. A department that gets screens is added to `ACCESS_DEPARTMENTS`.
- A new reader of `role_menu_permissions` must apply the switch as well.

## Alternatives rejected

- **Clear the ticks when a department is switched off:** a wrong click would lose the set-up.
- **A master switch for all Departments:** it does what switching off each department does, and is one more thing to check.
- **A menu key per department in the matrix:** it would need granting to every existing Role, and could be missed for one.
