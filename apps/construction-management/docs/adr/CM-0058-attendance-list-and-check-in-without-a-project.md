# CM-0058 — The attendance list: choose an Employee, take their attendance with a photo or by hand, on a Project or not

- Status: accepted (2026-12-20, the owner asked for it with a picture of another product's list); §3 amended by [CM-0076](CM-0076-own-check-in-on-every-page.md): an Employee records themselves without Employees Read
- Date: 2026-12-20
- Amends: [CM-0057](CM-0057-every-employees-attendance-in-hrms.md) §1 (the page opens on the list; **Mark** is now **Mark many**) and its consequence that Check-In is only a Project's, [CM-0043](CM-0043-site-check-in.md) §1 (an entry named a Project)
- Relates to: [CM-0011](CM-0011-attendance-check-in-out-and-working-hours.md) (times and overtime), [CM-0012](CM-0012-hrms-product-decisions.md) (Branches & Sites), [CM-0044](CM-0044-check-ins-in-the-activity-feeds-and-teams-rows-open-profiles.md) (check-in entries in Activity), [CM-0050](CM-0050-role-department.md) (Departments)

## Context

All Employees (CM-0057) opened on the marking sheet: good for marking many, but it does not read as a list of who came when. The owner sent a picture of the list they want: Employee, Department, date, check-in, check-out with overtime, duration, the location recorded, and a Details button, filtered by status, Department, person and period, with an Excel export. From a row, they want to take that person's attendance, by hand or with the photo check-in the app already has.

That photo check-in (CM-0043) worked only on a Project. Most Employees of the owner's Company are on none, so for them the list could have offered typing only.

## Decision

### 1. The page

- All Employees has three tabs: **List** (first), **Mark many** (the sheet of CM-0057, unchanged) and **Month**.
- **List** shows Employee (with Employee Id and Project), Department and Role, Date, Status, Check-In, Check-Out with overtime, Duration (In to Out, the break shown under it) and Location recorded. The Department is the Role's (CM-0050); it is not stored on the Employee.
- The period is Today, Yesterday, This Week (from Monday), This Month, This Year or a Custom Range of up to 366 days. Filters: name or Employee Id, Status, Department, Project. They are kept in the address.
- **One date** lists every Employee the viewer may see, marked or not, because an unmarked row is where attendance is taken. **A longer period** lists only the days that are marked, newest first, 50 at a time.
- **Export Excel** gives the same rows as a file, all of them, to members with Attendance Export.
- The list has no amounts.

### 2. One Employee's day

Choosing a row (or its **Take** or **Details** button) opens that Employee's day beside the list:

- **With a photo**: Check In or Check Out, whichever is next, opens the camera screen of CM-0043 and comes back to the list. It is offered only for today, or for a night shift still open. The day's entries show under it with photo, time, place and who recorded them, and can be voided there.
- **By hand**: status, In, Out and break, shift, overtime and Paid Leave, with the sheet's own rules, Save and Clear day. Any past date, within the Back-dated Entry limit.

### 3. Check-In under no Project

- A check-in entry may have no Project (`check_in_events.project_id` null). Only an Employee on no live Project that day can be checked in so (400 `EMPLOYEE_NOT_WITHOUT_PROJECT`), as on the sheet. A Vendor always needs a Project (400 `PROJECT_REQUIRED`).
- Everything else of CM-0043 holds: the photo is required, the time is the server's, the first Check In marks the day Present and posts the wage, typed times win over the log, a void works the day out again.
- An Employee put on a Project after checking in under none is still checked out under none, so the day is not left open.
- It needs **Employees** Read (`masters.labours`) besides the Attendance permission, the rule of CM-0057 §3.
- A Project's Check-In screen and log show only that Project's entries. Entries under no Project show on the list, on the Employee's Activity tab and in the backup.

### 4. Where it was recorded

- A location is named by the Company's own **Branches & Sites** (HRMS Configuration): the nearest one it is inside of. Outside all of them it shows how far outside the Project's Site it was, or the coordinates. Each opens in Google Maps.
- A time nobody took a photo for reads **By hand**.
- Street names ("VN Colony, Nagercoil") are not shown: they need an outside service, which would be told where each Employee was. Adding the office and the sites as Branches & Sites gives them names without that.

### 5. The API

`GET …/attendance/labour/company/register` and `…/register/export`; `GET …/attendance/check-ins/employee-day`. On `check-ins`, `POST` takes `projectId: null` (it must be said, not left out), and `person` and the record photo take no `projectId`.

## Consequences

- One migration: `construction_labour.check_in_events.project_id` becomes nullable. Existing entries are unchanged.
- The camera screen moved to the shared components, since a Project's Check-In and this page both use it.
- An Employee on two Projects has a row for each on one date; attendance is taken at each.
- Paying an Employee on no Project is still not possible (CM-0057).

## Considered options

- **Replacing the marking sheet with the list:** marking 70 people one by one is slower than one Save, so the sheet stays.
- **Every date of a longer period, marked or not:** a year of 70 Employees is 25,000 rows, most of them empty. The Month tab shows gaps.
- **Sending Employees on no Project through a made-up Project to use the camera:** refused in CM-0057 for the sheet, for the same reasons.
