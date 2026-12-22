# CM-0071 — All Employees needs both Attendance menus

- Status: accepted (2026-12-22, the owner asked for it)
- Date: 2026-12-22
- Amends: [CM-0057](CM-0057-every-employees-attendance-in-hrms.md) §3 (`labour.attendance` alone opened the page)
- Relates to: [CM-0059](CM-0059-menus-follow-the-role.md) (an area shows while the Role opens one of its pages)

## Context

HRMS → Attendance → All Employees asked only for **Attendance** under Project Management (`labour.attendance`). The owner cleared everything under HRMS on a Role, and its people still saw Departments, Human Resources and HRMS → Attendance: that one page kept all three open. The default Project Manager and Site Engineer Roles did the same with HRMS and Human Resources both cleared.

## Decision

- All Employees needs Read on **Attendance Management** under HRMS (`hrms.attendance`) as well as `labour.attendance`. The menu entry, the page and its routes (`…/attendance/labour/company/…`) all check both.
- The rest is as before: Create, Update, Delete and Export are `labour.attendance`'s, a member sees the Projects they are on, and Employees on no Project need Employees Read. HRMS Attendance alone still does not open the page.
- A Project's own Attendance and Check-In do not change. They need `labour.attendance` only.

## Consequences

- Clearing HRMS on a Role takes all of HRMS away. Clearing Human Resources too takes the department away.
- A Role with `labour.attendance` and no HRMS Attendance Read loses All Employees. No default Role is in that position. There is no migration: the Owner ticks View on Attendance Management where the page should stay.
- Check-In under no Project (CM-0058) shares its routes with a Project's Check-In and keeps its own rule, `labour.attendance` with Employees Read. The app offers it only from All Employees.

## Alternatives rejected

- **Move the page out of HRMS:** the owner asked for it there (CM-0057).
- **Hide the menu entry only:** the page would still open from a link.
