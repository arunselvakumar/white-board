# CM-0057 — Every Employee's attendance on one page, on a Project or not

- Status: accepted (2026-12-20, the owner asked for it)
- Date: 2026-12-20
- Amends: [CM-0055](CM-0055-employees-replace-labours-and-site-engineers.md) §3 (a day needed a Project), [CM-0051](CM-0051-attendance-tab-on-people-pages.md) §3 and §5 (a day may have no Project)
- Amended by: [CM-0071](CM-0071-all-employees-needs-both-attendance-menus.md) (§3: the page needs HRMS Attendance Read too)
- Relates to: [CM-0004](CM-0004-ledger-first-balances.md) (the wage ledger), [CM-0011](CM-0011-attendance-check-in-out-and-working-hours.md) (times and overtime), [CM-0033](CM-0033-one-page-staff-no-designations-labours-on-many-projects.md) (many Projects), [CM-0034](CM-0034-hr-main-menu.md) (Human Resources)

## Context

Human Resources → HRMS → Attendance is about Office Staff: they check in on their own phones. Employees (CM-0055) are marked on each Project's attendance sheet, one Project at a time, so nobody could see or mark the whole Company's day. An Employee on no Project could not be marked at all, because every attendance day had to name a Project.

The owner asked, on HRMS → Attendance → My Attendance, for attendance of all the Employees there.

## Questions the owner answered

| Question                                          | Answer                                                                                               |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Is the page only to look at, or to mark from too? | **Both.** Every Employee's day is marked from it, and wages follow as on a Project's sheet.          |
| What about an Employee on no Project?             | **They can be marked without one.** Their wages count for the Company and towards no Project's cost. |

## Decision

### 1. The page

- HRMS → Attendance gains **All Employees** (`/app/hrms/attendance/employees`), after My Attendance. Its title is **Employee Attendance**. It has two tabs: **Mark** and **Month**.
- **Mark** is the same sheet as a Project's (statuses, times, overtime, Paid Leave, Copy yesterday, Set times, Clear day), with a row for every active Employee who had joined by that day. Each row names its Project, or **No Project**. The list can be narrowed by Project, by name or Employee Id, and by what is saved (Not marked, Present, Half Day, Absent, On Leave, Holiday). One Save stores every changed row, or none.
- **Month** is the Employee × day grid with the month's totals.
- It is the Employees' register, not HRMS's. Office Staff check-ins stay on My Attendance, Team, Approvals and Monthly, and the two never mix.

### 2. One row per Employee and Project

- An Employee on several Projects has a row for each, because each Project they are marked at pays the day (CM-0033). Such rows say how many places there are.
- **Mark all present** and **Select all** leave those Employees out and say so. Otherwise one click would pay them twice.
- In the month, a date at two places counts once, by the better status (CM-0051's rule), and adds up the overtime and wages of both.

### 3. Who sees what

- The menu is `labour.attendance` (Attendance): Read to see, Create to mark, Update to change, Delete to clear, as on a Project. HRMS Attendance permissions do not open this page.
- A member sees rows at the Projects they are on; the Owner sees all. Employees on no Project need **Employees** Read (`masters.labours`) as well.
- An Employee who is only on Projects the viewer may not open is left out. They are not shown as No Project.
- Amounts need Employees Financial (`labour.labour`), as before.

### 4. A day without a Project

- `employee_attendance.project_id` may be null. There is one live day per Employee per date under no Project, kept by its own partial unique index.
- Only an Employee on no live Project that day can be marked there: 400 `EMPLOYEE_NOT_WITHOUT_PROJECT` otherwise. If they are put on a Project from an earlier day afterwards, the day stays, and can still be changed or cleared on this page. It is not moved to the Project.
- It posts to the wage ledger with no Project, so it is part of what the Employee is owed (balances belong to the person, not the Project) and of no Project's cost, dashboard or report.
- The Employee's Attendance and Activity tabs show it as **No Project**, to anyone who may open the Employee. The Central Employee Attendance report has a **No Project** group when it covers every Project. Backups include it, with no Project name.

### 5. The API

`/api/construction/labour/attendance/labour/company/…`: `sheet`, `mark`, `clear` and `month`. `mark` and `clear` take groups, one per Project or null; a row's error names its Employee and Project.

## Consequences

- **Paying** an Employee is still done on a Project's Payments → Wages, for someone on that Project. What an Employee on no Project is owed adds up, but the payment can be recorded only once they are on one.
- Check-In (CM-0043) is still a Project's: an Employee on no Project is marked on this page only.
- An Employee marked under no Project who is put on a Project and marked there for the same day is paid for both, like one on two Projects. The page shows both rows.

## Considered options

- **A read-only page over the Projects' sheets:** the owner wants to mark from it, and Employees on no Project would stay unmarked.
- **Putting every Employee on a Project first, or on a made-up "Office" Project:** it would put their wages in a Project's cost, and needs a set-up step before anyone can be marked.
- **Adding Employees to HRMS's Team and Monthly pages:** those show day statuses worked out from check-ins, shifts and leave, for a monthly salary. An Employee's day is a mark that pays a wage.
