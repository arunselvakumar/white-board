# 10 — HRMS (office and staff employees)

> **Since [ADR CM-0072](../adr/CM-0072-departments-in-the-permission-matrix.md) (2026-12-22):** screens no longer say HRMS. This is the **Attendance, leave and salary** group of Human Resources, behind the Human Resources switch in the Permission Matrix. HRMS Settings and the HRMS Dashboard are Human Resources Settings and Human Resources Dashboard, and the matrix rows dropped "Management" (Attendance, Leave, Salary, Holidays, Shifts, Employee Salary Set-up). Keys and addresses are unchanged, and this spec keeps the word HRMS.

> **Since [ADR CM-0062](../adr/CM-0062-office-staff-become-employees.md) (2026-12-21):** there is no Office Staff page. Everyone the Company employs, office people and the Owner included, is an **Employee**; a Team Member is only an Employee's sign-in, made and changed on the Employee's Sign-in card (mobile or email; a password or an invitation; Member Type). The Owner is an Employee on the fixed **Owner** Role under the system Department **Management**. Wherever this spec says Office Staff, Staff (for a person), Add Staff or Edit Staff, read Employee, Add Employee or the Employee's page. The ADR wins where they differ.

> **Since [ADR CM-0055](../adr/CM-0055-employees-replace-labours-and-site-engineers.md) (2026-11-27):** Labours and Site Engineers are one **Employee** record (Human Resources → Staff → Employees), told apart by their Role and its Department. Wherever this spec says Labour, Labourer, Supervisor or Site Engineer for a person, read Employee; the rules (wages, attendance, Check-In, transfers, ledger) apply to every Employee. The ADR wins where they differ.

HRMS manages the company's own salaried staff: office employees, engineers, supervisors, store keepers and other Team Members. It covers GPS / geo-fenced attendance, shifts and rotations, holidays, leave types, leave structures and balances, leave requests with approvals, salary structures, and monthly salary runs with payslips.

HRMS is **separate from site labour** (module 08, Labour & Vendor Attendance). Labours and vendor gangs are master records attached to projects and paid daily or monthly wages through Labour/Vendor payments. HRMS employees are **Team Members** (module 01) who log in to the app, check in on their own phones, apply for leave and see their own payslips.

Who uses it:

| Actor                                                                    | What they do                                                                                                                                  |
| ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Company owner / Admin                                                    | Configures HRMS Settings, branches and geo-fences, leave types and structures, salary structures, shift and rotation templates; runs salaries |
| Manager / approver (any Team Member holding `approve` on the HRMS menus) | Approves attendance entries, leave requests and cancellation requests; sees Team Attendance, Team Leaves, Team Salary                         |
| Employee (Normal or HRMS Team Member)                                    | Checks in and out, adds missed checkout or backdated attendance, applies for leave, requests cancellation, views own salary slips             |
| **HRMS Team Member** (member type)                                       | An employee who uses **only** HRMS: no projects, permissions come from the HRMS default permission set                                        |

Workspace placement (legacy): HRMS lives in the **Workspace** bottom tab (Workspace → HRMS, labelled "beta" in the legacy app). The home Projects tab also shows a **"Not checked in / Check In"** banner driven by HRMS attendance state (see module 11).

In our build HRMS is a group of the **Human Resources** main-menu area, at `/app/hrms` (ADR CM-0034); the old `/app/workspace/hrms` addresses redirect there.

---

## Legacy behaviour

### Navigation

The legacy app is Flutter web with hash routes. HRMS endpoints are under the lowercase v2-style API `v2/hrms/*` (Laravel). Exact screen routes for HRMS were not captured in the notes except via the menu; screen names below are the menu labels. The route `#/hrmsHome` is used in this document as the reference name for the HRMS landing screen (inferred — the route string was not captured).

HRMS menu (Workspace → HRMS):

1. **Dashboard**
   - Today's Snapshot: Present Today / On Leave / Employees
   - Present/Absent Breakdown
   - Day-Wise Trend
   - Pending Approvals
   - Team Leaves
2. **Attendance**
   - My Attendance: Check In / Check Out with geo-fence, Open Attendance, Add Missed Checkout, Add Backdated Attendance
   - All Employees: every Employee's day as a list, with photo check-in or marking by hand, and their month, on a Project or not ([ADR CM-0057](../adr/CM-0057-every-employees-attendance-in-hrms.md), [CM-0058](../adr/CM-0058-attendance-list-and-check-in-without-a-project.md)); the Employees' register of module 08, not HRMS's; needs Attendance under Project Management and Attendance Management under HRMS ([CM-0071](../adr/CM-0071-all-employees-needs-both-attendance-menus.md))
   - Team Attendance
   - Attendance Approvals
3. **Leave**
   - My Leaves: Apply Leave, Leave Details, credit history, Request Cancellation
   - Leave Approvals: tabs Pending / Approved / Rejected / Cancel Requests
4. **Salary**
   - My Salary
   - Team Salary: Calculate Salary (all team members, month), Pay Advance Salary (employee), Mark Salaries as Paid, approve
   - Salary slip view
5. **Configuration**
   - Holiday Management
   - Leave Structure (leave types and assignment)
   - Salary Structure (templates)
   - Shift Template and Rotation templates
   - Shift Management (assign shifts)
   - Employee Management (per-employee salary configuration)
   - HRMS Settings
   - Branches / geo-fences

### API surface (from `main.dart.js`)

| Area              | Endpoints                                                                                                                                                                                                                                                                                                     |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Settings          | `hrms/settings`                                                                                                                                                                                                                                                                                               |
| Branches / fences | `hrms/branches`, `hrms/branches/my-fences`, `hrms/branches/project-sites`                                                                                                                                                                                                                                     |
| Attendance        | `hrms/attendance/today`, `hrms/attendance/check-in`, `hrms/attendance/check-out`, `hrms/attendance/manual`, `hrms/attendance/missed-checkout`, `hrms/attendance/approvals`, `hrms/attendance/team-members`, `hrms/attendance/team-today`, `hrms/attendance/monthly-summary`, `hrms/attendance/report/monthly` |
| Dashboard         | `hrms/dashboard`                                                                                                                                                                                                                                                                                              |
| Holidays          | `hrms/holidays`, `hrms/holidays/import`, `hrms/holidays/sample`                                                                                                                                                                                                                                               |
| Leave types       | `hrms/leave-types`, `hrms/leave-types/accrual-options`                                                                                                                                                                                                                                                        |
| Leave structures  | `hrms/leave-structures`, `hrms/leave-structures/assignments`                                                                                                                                                                                                                                                  |
| Leave balances    | `hrms/leave-balances`, `hrms/leave-balances/accruals`, `hrms/leave-balances/accrue`, `hrms/leave-balances/initialize`, `hrms/leave-balances/initialize-by-structure`, `hrms/leave-balances/team`                                                                                                              |
| Leaves            | `hrms/leaves`, `hrms/leaves/approvals`, `hrms/leaves/team`, `hrms/leaves/report/team`                                                                                                                                                                                                                         |
| Shifts            | `hrms/shift-templates`, `hrms/shift-templates/active`, `hrms/rotation-templates`, `hrms/rotation-templates/active`, `hrms/employees/shift-assignments`                                                                                                                                                        |
| Salary            | `hrms/salary-structures`, `hrms/employees/salary`, `hrms/salaries`, `hrms/salaries/calculate-bulk`, `hrms/salaries/calculate-advance`, `hrms/salaries/report/team`                                                                                                                                            |
| Members           | `v2/hrms/team-members/default-permissions`                                                                                                                                                                                                                                                                    |

The home endpoint `home/projects` (v2) returns an attendance-state block (check-in banner with `geo_fence_required`), consumed by the Projects home tab.

### Screens

#### HRMS Settings

Single settings form backed by `hrms/settings`. See the HrmsSettings entity below for all fields. Values seen: `gps_requirement` 0 = Disabled; `attendance_grace_period` 15 minutes; `working_hours_per_day` 8; `half_day_hours` 4; `working_days` [1..5] (Mon–Fri).

#### Branches & Project Sites (geo-fences)

- List of fences: office branches and project-site fences.
- **New Office Branch**: Branch Name, Set Branch Location (map pin), Set Geo-Fence radius.
- **Project site geo-fence**: Site label, radius (attached to a project from module 03 — inferred from `hrms/branches/project-sites`).
- Actions: Edit Geo-fence, Remove Fence.
- `hrms/branches/my-fences` returns the fences applicable to the logged-in employee (inferred: their branch plus sites of projects they are assigned to).

#### My Attendance

- Shows today's state from `hrms/attendance/today`: `entries[]`, `total_hours`, `is_holiday`, `has_active_entry`, status (e.g. Absent = 3).
- **Check In** / **Check Out** buttons. GPS captured when `gps_requirement` is enabled.
- Guards and messages:
  - "Outside Fence" — blocks check-in when the device location is outside every applicable fence.
  - "Office location is not configured" — shown when GPS is required but no branch/fence exists.
  - Active check-in guard — cannot check in again while an entry is open (`has_active_entry`).
- **Open Attendance** — the currently open (checked-in, not checked-out) entry.
- **Add Missed Checkout** — supply a checkout time for an earlier entry that was never closed (`hrms/attendance/missed-checkout`).
- **Add Backdated Attendance** — manual entry for a past date (`hrms/attendance/manual`), subject to Back Dated Entry Control for module "HRMS → Attendance" (module 12).

#### Team Attendance

- `hrms/attendance/team-today`: today's status for each team member.
- `hrms/attendance/team-members`: list of members the viewer can see (inferred: driven by `viewAll`).
- Monthly summary (`hrms/attendance/monthly-summary`) and monthly report (`hrms/attendance/report/monthly`).

#### Attendance Approvals

- `hrms/attendance/approvals`: list of manual / missed-checkout / backdated entries awaiting approval (inferred: geo check-ins inside a fence do not need approval).
- Approve / Reject.

#### Holiday Management

- List of holidays for the year.
- **Add Holiday**: Holiday Name, Date, Holiday Type (National / Festival / Company), Optional Holiday flag, Description.
- **Import Holidays** via `.xlsx`; download sample from `hrms/holidays/sample`; upload to `hrms/holidays/import`.

#### Leave Structure

- **Leave types** tab: list and add/edit leave types (fields below). `hrms/leave-types/accrual-options` supplies the accrual mode/frequency choices.
- **Leave structures**: named bundles of leave types with entitlements (inferred structure — see entity).
- **Assignments**: assign a structure to employees (`hrms/leave-structures/assignments`).

#### Leave Balances

- Per employee, per leave type, per year: allocated, entitlement, used, remaining, carried forward, last accrual period.
- Actions: **Initialize** (create balance rows for the year), **Initialize by structure** (create balances from the employee's assigned leave structure), **Accrue** (post the next accrual period's credit).
- Credit history: `hrms/leave-balances/accruals` (list of accrual credits).
- Team balances: `hrms/leave-balances/team`.

#### My Leaves / Apply Leave

- Apply Leave form: Employee (only for managers applying on behalf), Leave Type*, From Date, To Date, Day Breakdown (per day: Full / Morning / Afternoon), Total leave (computed), Reason (minimum 10 characters), live leave balance.
- Leave Details screen; credit history.
- **Request Cancellation** — sends a cancellation request to the manager; message: balance updated after request approved.

#### Leave Approvals

- Tabs: Pending / Approved / Rejected / Cancel Requests.
- Approve with **Approval Remarks**; Reject with **Rejection Reason**; Cancel requests show **Cancellation Reason**.
- Team leave list `hrms/leaves/team`; team report `hrms/leaves/report/team`.

#### Shift Template

- Fields: Shift Name*, Start Time, End Time, Working Days, Working Hours, Half Day Hours, Grace Period (minutes), Overtime Allowed, Active.
- `hrms/shift-templates/active` lists active ones for pickers.

#### Rotation Template

- Rotation Name*, Rotation Type: Week | Month | Custom Cycle (Days per cycle 2–12), Cycle Shifts (select a shift per cycle slot), Active.
- `hrms/rotation-templates/active` for pickers.

#### Shift Management

- Assign a shift template or rotation template to employees (`hrms/employees/shift-assignments`). Assignment runs **"Until changed"**.

#### Salary Structure (templates)

- Template Name, Description, Salary Components (e.g. Basic, Special Allowance; Add/Edit Component).
- PF Applicable + PF %, "cap at statutory wage ceiling" + PF Wage Ceiling.
- ESI Applicable + ESI %.
- Professional Tax Applicable + PT Amount per month.
- Deduct for Absent Days; Deduct for Unpaid Leave.
- Other Deductions.

#### Employee Management (salary configuration)

- List of employees with status **Configured / Not Set**.
- Per employee: pick salary structure and amounts (`hrms/employees/salary`).
- **Save All** to save the whole grid.

#### Salary — My Salary / Team Salary

- **Calculate Salary**: for all team members, for a month (`hrms/salaries/calculate-bulk`).
- **Pay Advance Salary**: for one employee (`hrms/salaries/calculate-advance`).
- **Mark Salaries as Paid**.
- Approve salaries.
- Team salary report `hrms/salaries/report/team`.
- Salary slip (payslip) with Attendance Details, Earnings, Gross, Statutory Deductions, Absent Deduction, Other Deductions, Net Payable (see SalarySlip entity).

#### HRMS Dashboard

See module 11 for widget detail; summary here: Today's Snapshot (Present Today / On Leave / Employees), Present/Absent Breakdown, Day-Wise Trend, Pending Approvals, Team Leaves (`hrms/dashboard`).

### Member types (link to module 01)

> **Since [ADR CM-0078](../adr/CM-0078-no-member-type-on-the-employee-form.md) (2026-12-24):** the Employee form does not ask for the type. Everyone new is Normal, and the **HRMS Staff** Role gives attendance, leave and salary without Projects.

The Team Member form (`#/employeeAddUpdate`) has a **Type**:

- **Normal Team Member** — works on projects; step 2 Select Projects, step 3 Role Permissions (`#/employeeRolePermission`). Also an HRMS employee (can check in, apply leave) if granted HRMS permissions.
- **HRMS Team Member** — HRMS only (attendance, leave, salary); no projects; permissions come from `v2/hrms/team-members/default-permissions`.

Record flags: `isHrmsMember`, `memberType`. Subscription counts **HRMS Team Member** as its own grant with an add-on at ₹30/month per unit (module 01 subscription).

---

## Entities & fields

Type notation: `string`, `text`, `int`, `decimal(p,s)`, `bool`, `date`, `time`, `datetime`, `enum{...}`, `FK → Entity`, `json`, `file[]`. "Legacy field" is the API field name observed in the notes; "—" means not observed (field name proposed for the rebuild).

### HrmsSettings (one per company)

| Field                   | Legacy field              | Type                | Required   | Notes                                                                                             |
| ----------------------- | ------------------------- | ------------------- | ---------- | ------------------------------------------------------------------------------------------------- |
| Company                 | —                         | FK → Company        | yes        | One row per company (inferred)                                                                    |
| GPS requirement         | `gps_requirement`         | enum{0 Disabled, …} | yes        | Only 0 = Disabled observed; other values not captured (likely "Required" / "Optional" — inferred) |
| Attendance grace period | `attendance_grace_period` | int (minutes)       | yes        | Seen 15                                                                                           |
| Leave approval levels   | `leave_approval_levels`   | int                 | yes        | Number of approval steps for leave (default level; leave type can override via `approval_levels`) |
| Auto salary calculation | `auto_salary_calculation` | bool                | yes        | When true, salary run is calculated automatically on `salary_calculation_day`                     |
| Salary calculation day  | `salary_calculation_day`  | int (1–31)          | if auto    | Day of month for auto run                                                                         |
| Working hours per day   | `working_hours_per_day`   | decimal(4,2)        | yes        | Seen 8                                                                                            |
| Half-day hours          | `half_day_hours`          | decimal(4,2)        | yes        | Seen 4                                                                                            |
| Carry forward enabled   | `carry_forward_enabled`   | bool                | yes        | Company-level switch                                                                              |
| Carry forward max days  | `carry_forward_max_days`  | decimal(5,2)        | if enabled | Company-level cap                                                                                 |
| Leave accrual enabled   | `leave_accrual_enabled`   | bool                | yes        | Company-level switch for periodic credit                                                          |
| Working days            | `working_days`            | int[]               | yes        | ISO weekday numbers; seen [1,2,3,4,5]                                                             |

### Branch (office geo-fence)

| Field      | Legacy field | Type                            | Required       | Notes                                          |
| ---------- | ------------ | ------------------------------- | -------------- | ---------------------------------------------- |
| Name       | —            | string                          | yes            | "Branch Name"                                  |
| Latitude   | —            | decimal(9,6)                    | yes            | "Set Branch Location"                          |
| Longitude  | —            | decimal(9,6)                    | yes            |                                                |
| Radius (m) | —            | int                             | yes            | "Set Geo-Fence radius"; unit metres (inferred) |
| Kind       | —            | enum{OfficeBranch, ProjectSite} | yes            | Two flavours in the UI (inferred single table) |
| Project    | —            | FK → Project (module 03)        | if ProjectSite | `hrms/branches/project-sites`                  |
| Site label | —            | string                          | if ProjectSite | "Site label"                                   |

### EmployeeBranch (inferred)

| Field    | Legacy field | Type            | Required | Notes                                                                                              |
| -------- | ------------ | --------------- | -------- | -------------------------------------------------------------------------------------------------- |
| Employee | —            | FK → TeamMember | yes      | Which fences apply to whom; mechanism not captured — `my-fences` implies a per-employee resolution |
| Branch   | —            | FK → Branch     | yes      |                                                                                                    |

### AttendanceEntry

One row per check-in/check-out pair. A day can have several entries (`entries[]`, `total_hours`).

| Field                          | Legacy field | Type                                  | Required        | Notes                                                                      |
| ------------------------------ | ------------ | ------------------------------------- | --------------- | -------------------------------------------------------------------------- |
| Employee                       | —            | FK → TeamMember                       | yes             |                                                                            |
| Date                           | —            | date                                  | yes             | Attendance day                                                             |
| Check-in at                    | —            | datetime                              | yes             |                                                                            |
| Check-in latitude / longitude  | —            | decimal(9,6) ×2                       | if GPS required |                                                                            |
| Check-in fence                 | —            | FK → Branch                           | no              | Fence matched at check-in (inferred)                                       |
| Check-out at                   | —            | datetime                              | no              | Null while open (`has_active_entry`)                                       |
| Check-out latitude / longitude | —            | decimal(9,6) ×2                       | no              |                                                                            |
| Source                         | —            | enum{CheckIn, Manual, MissedCheckout} | yes             | Manual = backdated; MissedCheckout = checkout filled later (inferred enum) |
| Hours                          | —            | decimal(5,2)                          | derived         | Sum feeds `total_hours`                                                    |
| Approval status                | —            | enum{Pending, Approved, Rejected}     | yes             | For manual/missed entries (inferred)                                       |
| Approved/Rejected by           | —            | FK → TeamMember                       | no              |                                                                            |
| Remarks / reason               | —            | text                                  | no              | (inferred)                                                                 |

### AttendanceDay (derived view of `hrms/attendance/today`)

| Field            | Legacy field       | Type                 | Required | Notes                                                                                                                                                   |
| ---------------- | ------------------ | -------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Entries          | `entries`          | AttendanceEntry[]    | —        |                                                                                                                                                         |
| Total hours      | `total_hours`      | decimal(5,2)         | —        |                                                                                                                                                         |
| Is holiday       | `is_holiday`       | bool                 | —        | From Holiday + working days                                                                                                                             |
| Has active entry | `has_active_entry` | bool                 | —        | Open check-in exists                                                                                                                                    |
| Status           | `status`           | enum{…, 3 Absent, …} | —        | Only Absent = 3 observed; full list not captured. Payslip terms imply Present, Absent, Half Day, Paid Leave, Unpaid Leave, Week Off, Holiday (inferred) |

### Holiday

| Field       | Legacy field | Type                              | Required | Notes                   |
| ----------- | ------------ | --------------------------------- | -------- | ----------------------- |
| Name        | —            | string                            | yes      | "Holiday Name"          |
| Date        | —            | date                              | yes      |                         |
| Type        | —            | enum{National, Festival, Company} | yes      |                         |
| Optional    | —            | bool                              | yes      | "Optional Holiday flag" |
| Description | —            | text                              | no       |                         |

### LeaveType

| Field                | Legacy field           | Type                          | Required         | Notes                                                      |
| -------------------- | ---------------------- | ----------------------------- | ---------------- | ---------------------------------------------------------- |
| Name                 | —                      | string                        | yes              |                                                            |
| Yearly limit         | `yearly_limit`         | decimal(6,2)                  | yes              | Days per year                                              |
| Is paid              | `is_paid`              | bool                          | yes              |                                                            |
| Requires approval    | `requires_approval`    | bool                          | yes              |                                                            |
| Approval levels      | `approval_levels`      | int                           | if approval      |                                                            |
| Max consecutive days | `max_consecutive_days` | int                           | no               |                                                            |
| Carry forward        | `carry_forward`        | bool                          | yes              |                                                            |
| Max carry forward    | `max_carry_forward`    | decimal(6,2)                  | if carry forward |                                                            |
| Accrual mode         | `accrual_mode`         | enum (from `accrual-options`) | yes              | Values not captured; likely upfront vs periodic (inferred) |
| Accrual frequency    | `accrual_frequency`    | enum{monthly, …}              | if accrual       | Only `monthly` observed                                    |
| Accrual day          | `accrual_day`          | int                           | if accrual       | Day of period credit is posted                             |
| Allow advance use    | `allow_advance_use`    | bool                          | yes              | Use leave not yet accrued                                  |
| Credit per period    | `credit_per_period`    | decimal(6,2)                  | if accrual       | e.g. 1.25                                                  |
| Is active            | `is_active`            | bool                          | yes              |                                                            |

**Seeded leave types (verbatim from notes):**

| Name             | Yearly limit | Paid   | Credit per period | Carry forward |
| ---------------- | ------------ | ------ | ----------------- | ------------- |
| Casual Leave     | 12           | paid   | —                 | —             |
| Compensatory Off | 0            | paid   | —                 | —             |
| Loss of Pay      | 0            | unpaid | —                 | —             |
| Maternity        | 182          | paid   | 15.17 / month     | —             |
| Privilege Leave  | 15           | paid   | 1.25 / month      | yes           |
| Sick             | 7            | paid   | 0.58 / month      | —             |

"—" = not stated in the notes.

### LeaveStructure (inferred shape)

| Field | Legacy field | Type                 | Required | Notes                           |
| ----- | ------------ | -------------------- | -------- | ------------------------------- |
| Name  | —            | string               | yes      |                                 |
| Lines | —            | LeaveStructureLine[] | yes      | Leave types included (inferred) |

### LeaveStructureLine (inferred)

| Field       | Legacy field | Type                | Required | Notes                                 |
| ----------- | ------------ | ------------------- | -------- | ------------------------------------- |
| Structure   | —            | FK → LeaveStructure | yes      |                                       |
| Leave type  | —            | FK → LeaveType      | yes      |                                       |
| Entitlement | —            | decimal(6,2)        | no       | Override of `yearly_limit` (inferred) |

### LeaveStructureAssignment

| Field          | Legacy field | Type                | Required | Notes      |
| -------------- | ------------ | ------------------- | -------- | ---------- |
| Employee       | —            | FK → TeamMember     | yes      |            |
| Structure      | —            | FK → LeaveStructure | yes      |            |
| Effective from | —            | date                | no       | (inferred) |

### LeaveBalance

| Field               | Legacy field          | Type            | Required | Notes                                 |
| ------------------- | --------------------- | --------------- | -------- | ------------------------------------- |
| Employee            | —                     | FK → TeamMember | yes      |                                       |
| Leave type          | —                     | FK → LeaveType  | yes      |                                       |
| Year                | —                     | int             | yes      | Calendar or leave year (not captured) |
| Total allocated     | `total_allocated`     | decimal(6,2)    | yes      |                                       |
| Annual entitlement  | `annual_entitlement`  | decimal(6,2)    | yes      |                                       |
| Used                | `used`                | decimal(6,2)    | yes      |                                       |
| Remaining           | `remaining`           | decimal(6,2)    | derived  | allocated − used (inferred)           |
| Carried forward     | `carried_forward`     | decimal(6,2)    | yes      | From previous year                    |
| Last accrual period | `last_accrual_period` | string/date     | no       | e.g. month key                        |

### LeaveAccrual (credit history, `leave-balances/accruals`)

| Field     | Legacy field | Type                                             | Required | Notes                      |
| --------- | ------------ | ------------------------------------------------ | -------- | -------------------------- |
| Balance   | —            | FK → LeaveBalance                                | yes      |                            |
| Period    | —            | string/date                                      | yes      |                            |
| Credit    | —            | decimal(6,2)                                     | yes      | `credit_per_period` posted |
| Kind      | —            | enum{Accrual, Initial, CarryForward, Adjustment} | yes      | (inferred)                 |
| Posted at | —            | datetime                                         | yes      |                            |

### LeaveRequest

| Field                  | Legacy field | Type                                                                | Required                  | Notes                                                                     |
| ---------------------- | ------------ | ------------------------------------------------------------------- | ------------------------- | ------------------------------------------------------------------------- |
| Employee               | —            | FK → TeamMember                                                     | yes                       | Manager may pick another employee                                         |
| Leave type             | —            | FK → LeaveType                                                      | yes                       |                                                                           |
| From date              | —            | date                                                                | yes                       |                                                                           |
| To date                | —            | date                                                                | yes                       |                                                                           |
| Total leave            | —            | decimal(5,1)                                                        | derived                   | Sum of day breakdown                                                      |
| Reason                 | —            | text                                                                | yes                       | Min 10 characters                                                         |
| Status                 | —            | enum{Pending, Approved, Rejected, CancellationRequested, Cancelled} | yes                       | Tabs show Pending/Approved/Rejected/Cancel Requests (exact enum inferred) |
| Current approval level | —            | int                                                                 | no                        | For multi-level (inferred)                                                |
| Approval remarks       | —            | text                                                                | no                        |                                                                           |
| Rejection reason       | —            | text                                                                | if rejected               |                                                                           |
| Cancellation reason    | —            | text                                                                | if cancellation requested |                                                                           |
| Applied by             | —            | FK → TeamMember                                                     | yes                       | Differs from employee when manager applies                                |

### LeaveRequestDay

| Field   | Legacy field | Type                           | Required | Notes                                          |
| ------- | ------------ | ------------------------------ | -------- | ---------------------------------------------- |
| Request | —            | FK → LeaveRequest              | yes      |                                                |
| Date    | —            | date                           | yes      |                                                |
| Session | —            | enum{Full, Morning, Afternoon} | yes      | Full = 1.0, Morning/Afternoon = 0.5 (inferred) |

### LeaveApproval (inferred)

| Field      | Legacy field | Type                     | Required | Notes |
| ---------- | ------------ | ------------------------ | -------- | ----- |
| Request    | —            | FK → LeaveRequest        | yes      |       |
| Level      | —            | int                      | yes      |       |
| Approver   | —            | FK → TeamMember          | yes      |       |
| Decision   | —            | enum{Approved, Rejected} | yes      |       |
| Remarks    | —            | text                     | no       |       |
| Decided at | —            | datetime                 | yes      |       |

### ShiftTemplate

| Field              | Legacy field | Type         | Required | Notes                                          |
| ------------------ | ------------ | ------------ | -------- | ---------------------------------------------- |
| Shift name         | —            | string       | yes      |                                                |
| Start time         | —            | time         | yes      |                                                |
| End time           | —            | time         | yes      | Can cross midnight (inferred)                  |
| Working days       | —            | int[]        | yes      |                                                |
| Working hours      | —            | decimal(4,2) | yes      |                                                |
| Half day hours     | —            | decimal(4,2) | yes      |                                                |
| Grace period (min) | —            | int          | yes      | Overrides `attendance_grace_period` (inferred) |
| Overtime allowed   | —            | bool         | yes      |                                                |
| Active             | —            | bool         | yes      |                                                |

### RotationTemplate

| Field          | Legacy field | Type                           | Required       | Notes                    |
| -------------- | ------------ | ------------------------------ | -------------- | ------------------------ |
| Rotation name  | —            | string                         | yes            |                          |
| Rotation type  | —            | enum{Week, Month, CustomCycle} | yes            |                          |
| Days per cycle | —            | int (2–12)                     | if CustomCycle |                          |
| Cycle shifts   | —            | FK → ShiftTemplate[] (ordered) | yes            | One shift per cycle slot |
| Active         | —            | bool                           | yes            |                          |

### ShiftAssignment

| Field             | Legacy field | Type                  | Required | Notes                  |
| ----------------- | ------------ | --------------------- | -------- | ---------------------- |
| Employee          | —            | FK → TeamMember       | yes      |                        |
| Shift template    | —            | FK → ShiftTemplate    | one of   |                        |
| Rotation template | —            | FK → RotationTemplate | one of   |                        |
| Effective from    | —            | date                  | yes      | (inferred)             |
| Effective to      | —            | date                  | no       | Null = "Until changed" |

### SalaryStructure (template)

| Field                         | Legacy field | Type              | Required  | Notes                              |
| ----------------------------- | ------------ | ----------------- | --------- | ---------------------------------- |
| Template name                 | —            | string            | yes       |                                    |
| Description                   | —            | text              | no        |                                    |
| Components                    | —            | SalaryComponent[] | yes       | e.g. Basic, Special Allowance      |
| PF applicable                 | —            | bool              | yes       |                                    |
| PF %                          | —            | decimal(5,2)      | if PF     |                                    |
| Cap at statutory wage ceiling | —            | bool              | if PF     |                                    |
| PF wage ceiling               | —            | decimal(14,2)     | if capped | Statutory ₹15,000 (research §2)    |
| ESI applicable                | —            | bool              | yes       |                                    |
| ESI %                         | —            | decimal(5,2)      | if ESI    | Employee share 0.75% (research §2) |
| Professional Tax applicable   | —            | bool              | yes       |                                    |
| PT amount per month           | —            | decimal(14,2)     | if PT     |                                    |
| Deduct for absent days        | —            | bool              | yes       |                                    |
| Deduct for unpaid leave       | —            | bool              | yes       |                                    |
| Other deductions              | —            | SalaryDeduction[] | no        |                                    |

### SalaryComponent

| Field              | Legacy field | Type                 | Required | Notes                                       |
| ------------------ | ------------ | -------------------- | -------- | ------------------------------------------- |
| Structure          | —            | FK → SalaryStructure | yes      |                                             |
| Name               | —            | string               | yes      | Basic, Special Allowance, …                 |
| Amount / basis     | —            | decimal(14,2)        | yes      | Fixed vs % of gross not captured (inferred) |
| Counts for PF wage | —            | bool                 | no       | (inferred; needed to compute PF)            |

### SalaryDeduction (other deductions)

| Field                 | Legacy field | Type          | Required | Notes |
| --------------------- | ------------ | ------------- | -------- | ----- |
| Structure or employee | —            | FK            | yes      |       |
| Name                  | —            | string        | yes      |       |
| Amount                | —            | decimal(14,2) | yes      |       |

### EmployeeSalaryConfig (`hrms/employees/salary`)

| Field             | Legacy field | Type                     | Required | Notes                             |
| ----------------- | ------------ | ------------------------ | -------- | --------------------------------- |
| Employee          | —            | FK → TeamMember          | yes      |                                   |
| Salary structure  | —            | FK → SalaryStructure     | yes      |                                   |
| Base / CTC amount | —            | decimal(14,2)            | yes      | "Base Salary" on the slip         |
| Component amounts | —            | json                     | no       | Per-employee overrides (inferred) |
| Status            | —            | enum{Configured, NotSet} | derived  |                                   |

### SalaryRun / SalarySlip (`hrms/salaries`)

The legacy app shows one salary row per employee per month; a "run" groups them (inferred).

| Field             | Legacy field | Type                             | Required | Notes                                               |
| ----------------- | ------------ | -------------------------------- | -------- | --------------------------------------------------- |
| Employee          | —            | FK → TeamMember                  | yes      |                                                     |
| Month             | —            | date (yyyy-mm)                   | yes      |                                                     |
| Kind              | —            | enum{Regular, Advance}           | yes      | Advance via `calculate-advance`                     |
| Status            | —            | enum{Calculated, Approved, Paid} | yes      | Draft/approve/paid inferred from actions            |
| Working Days      | —            | decimal(5,2)                     | yes      |                                                     |
| Present           | —            | decimal(5,2)                     | yes      |                                                     |
| Absent            | —            | decimal(5,2)                     | yes      |                                                     |
| Paid Leave        | —            | decimal(5,2)                     | yes      |                                                     |
| Unpaid            | —            | decimal(5,2)                     | yes      |                                                     |
| Half Days         | —            | decimal(5,2)                     | yes      |                                                     |
| Payable Days      | —            | decimal(5,2)                     | yes      |                                                     |
| Week Off          | —            | decimal(5,2)                     | yes      |                                                     |
| Holidays          | —            | decimal(5,2)                     | yes      |                                                     |
| Overtime Hrs      | —            | decimal(6,2)                     | yes      |                                                     |
| Total Hrs         | —            | decimal(6,2)                     | yes      |                                                     |
| Base Salary       | —            | decimal(14,2)                    | yes      | Earnings                                            |
| Components        | —            | json                             | yes      | Earnings lines                                      |
| Gross Salary      | —            | decimal(14,2)                    | yes      |                                                     |
| PF                | —            | decimal(14,2)                    | yes      | Statutory deduction                                 |
| ESI               | —            | decimal(14,2)                    | yes      |                                                     |
| Professional Tax  | —            | decimal(14,2)                    | yes      |                                                     |
| Absent Deduction  | —            | decimal(14,2)                    | yes      |                                                     |
| Other Deductions  | —            | decimal(14,2)                    | yes      |                                                     |
| Advance recovered | —            | decimal(14,2)                    | no       | (inferred — an advance must be recovered somewhere) |
| Net Payable       | —            | decimal(14,2)                    | yes      |                                                     |
| Approved by / at  | —            | FK / datetime                    | no       |                                                     |
| Paid at           | —            | datetime                         | no       |                                                     |

### HrmsDefaultPermissionSet (`v2/hrms/team-members/default-permissions`)

| Menu                      | Flags                      |
| ------------------------- | -------------------------- |
| HRMS #78                  | read                       |
| Holiday Management #79    | read                       |
| Attendance Management #80 | create, read, notification |
| Leave Management #81      | create, read, notification |
| Salary Management #82     | read                       |

---

## Workflows & states

### 1. Configure HRMS (admin, one time)

1. Open HRMS Settings; set GPS requirement, grace period, working hours, half-day hours, working days, leave approval levels, carry forward, accrual, auto salary calculation and day.
2. Add office Branch(es) with location and radius; add Project-site fences for projects where staff check in.
3. Add Holidays (or import `.xlsx` from the sample).
4. Review seeded Leave Types; add or edit.
5. Create Leave Structures; assign to employees.
6. Initialize leave balances (per employee, or by structure).
7. Create Shift Templates and Rotation Templates; assign through Shift Management.
8. Create Salary Structures; configure each employee in Employee Management (Save All).

### 2. Daily check-in / check-out

1. Employee opens Attendance → My Attendance.
2. Taps Check In. If GPS required: device location sent; server resolves `my-fences`.
   - No fence configured → "Office location is not configured".
   - Outside every fence → "Outside Fence", blocked.
   - Already open entry → blocked by active check-in guard.
3. Entry created with check-in time; `has_active_entry` = true.
4. Employee taps Check Out → entry closed; hours added to `total_hours`.
5. Multiple pairs per day allowed (entries[]).
6. Day status derived (Present / Half Day / Absent etc.) from total hours vs `working_hours_per_day` / `half_day_hours` and shift, with grace period applied to late check-in (inferred).

### 3. Missed checkout

1. Employee opens the open entry from a previous day (Open Attendance).
2. Add Missed Checkout with time (and reason — inferred).
3. Entry goes to Attendance Approvals; on approve, hours count.

### 4. Backdated attendance

1. Employee taps Add Backdated Attendance; picks date, check-in and check-out times.
2. Back Dated Entry Control (module 12, HRMS → Attendance) checks the day limit.
3. Entry goes to approvals.

```mermaid
stateDiagram-v2
    [*] --> Open: Check In (GPS ok)
    Open --> Closed: Check Out
    Open --> PendingApproval: Add Missed Checkout
    [*] --> PendingApproval: Add Backdated (manual)
    PendingApproval --> Approved: Approver approves
    PendingApproval --> Rejected: Approver rejects
    Closed --> [*]
    Approved --> [*]
    Rejected --> [*]
```

### 5. Leave request

1. Employee (or manager on behalf) opens Apply Leave; picks Leave Type; live balance shown.
2. Picks From/To; Day Breakdown lists each date with Full / Morning / Afternoon; total computed.
3. Enters reason (≥10 chars); submits.
4. If leave type `requires_approval` = false → Approved immediately (inferred). Otherwise Pending at level 1.
5. Approver sees it under Pending; Approve with remarks → next level or Approved; Reject with reason → Rejected.
6. Balance `used` increases on approval (inferred; the cancellation copy states balance is updated after approval).
7. Employee may Request Cancellation with reason → appears under Cancel Requests; manager approves → Cancelled and balance restored; rejects → stays Approved.

```mermaid
stateDiagram-v2
    [*] --> Pending: Apply (requires_approval)
    [*] --> Approved: Apply (no approval needed)
    Pending --> Pending: Level n approved, more levels
    Pending --> Approved: Final level approves
    Pending --> Rejected: Rejected with reason
    Approved --> CancellationRequested: Request Cancellation
    CancellationRequested --> Cancelled: Manager approves
    CancellationRequested --> Approved: Manager rejects
    Rejected --> [*]
    Cancelled --> [*]
```

Whether a Pending request can be withdrawn by the employee was not captured (open question).

### 6. Leave balance lifecycle

1. **Initialize**: create LeaveBalance rows for employee × leave type × year with entitlement.
2. **Initialize by structure**: same, using the employee's assigned structure.
3. **Accrue**: for accrual-mode leave types, post `credit_per_period` for the period (monthly on `accrual_day`); update `last_accrual_period`; log to accruals.
4. **Carry forward** at year end: unused balance up to `max_carry_forward` (leave type) and `carry_forward_max_days` (company) moves to next year's `carried_forward`.
5. **Advance use**: when `allow_advance_use`, employee may apply beyond the accrued balance up to the yearly limit (inferred).

### 7. Shift assignment

1. Admin creates Shift Templates (times, hours, grace, OT).
2. Optionally builds a Rotation Template: Week / Month / Custom Cycle (2–12 days), choosing a shift per slot.
3. Shift Management: assign shift or rotation to employees, effective "Until changed".
4. Attendance evaluation uses the assigned shift for late, half day and OT (inferred).

### 8. Salary run

1. Employee Management: each employee must be Configured (structure + amounts).
2. Team Salary → Calculate Salary for a month (all team members), or automatically on `salary_calculation_day` if `auto_salary_calculation`.
3. For each employee: count working days, present, absent, paid/unpaid leave, half days, week off, holidays, OT and total hours → payable days; compute earnings, gross, PF (capped at wage ceiling if set), ESI, PT, absent deduction (if enabled), unpaid-leave deduction (if enabled), other deductions → net payable.
4. Approver approves.
5. Mark Salaries as Paid.
6. Pay Advance Salary: separate advance row for one employee (recovery in a later run — inferred).
7. Employee sees slip in My Salary.

```mermaid
stateDiagram-v2
    [*] --> Calculated: Calculate Salary (bulk / auto)
    Calculated --> Calculated: Recalculate
    Calculated --> Approved: Approve
    Approved --> Paid: Mark Salaries as Paid
    [*] --> AdvancePaid: Pay Advance Salary
    AdvancePaid --> Recovered: Deducted in a later run (inferred)
    Paid --> [*]
```

---

## Business rules & validations

- Check-in is blocked when GPS is required and the location is outside every applicable fence ("Outside Fence").
- Check-in is blocked when GPS is required and no office location / fence is configured ("Office location is not configured").
- An employee cannot hold two open attendance entries (active check-in guard).
- Late arrival is tolerated within `attendance_grace_period` (15 min default) or the shift's Grace Period.
- Half day = worked hours ≥ `half_day_hours` but < `working_hours_per_day` (inferred threshold rule).
- Working days default Mon–Fri ([1..5]); non-working days are Week Off on the slip.
- Holidays: Type ∈ {National, Festival, Company}; Optional holidays do not apply to everyone (inferred: employee opts in).
- Holiday import accepts only `.xlsx` in the sample layout.
- Backdated attendance and leave are subject to Back Dated Entry Control (module 12: HRMS group → Attendance, Leave, Holiday).
- Leave reason must be at least 10 characters.
- Leave Day Breakdown: each date is Full, Morning or Afternoon; total = sum.
- Leave cannot exceed `max_consecutive_days` for the type.
- Leave cannot exceed remaining balance unless `allow_advance_use`.
- Loss of Pay and Compensatory Off are seeded with yearly limit 0 (LOP unlimited unpaid; Comp Off credited by adjustment — inferred).
- Multi-level leave approval: number of levels from `leave_approval_levels` (company) or `approval_levels` (type).
- Rejection requires a Rejection Reason; cancellation requires a Cancellation Reason; approval remarks optional (inferred).
- Leave balance is updated only after the cancellation request is approved.
- Carry forward only if company `carry_forward_enabled` and type `carry_forward`; capped by both maxima.
- Accrual only if company `leave_accrual_enabled`; credit = `credit_per_period` each `accrual_frequency` on `accrual_day`.
- Rotation Custom Cycle length must be 2–12 days.
- Shift assignment stays in force until changed.
- Salary Calculate requires the employee's salary configuration to be "Configured".
- PF computed on PF wage capped at PF Wage Ceiling when "cap at statutory wage ceiling" is on.
- PT applied as a flat PT amount per month when applicable.
- Absent days deducted only when "Deduct for Absent Days"; unpaid leave deducted only when "Deduct for Unpaid Leave".
- Salary can be marked Paid only after approval (inferred from order of actions).
- HRMS Team Members have no project access; their permissions are the HRMS default set.
- Subscription: HRMS Team Members count against the "HRMS Team Member" grant; add-on ₹30/month per unit.

---

## Permissions

Menu flags from `RolePermissions/DefaultMenuPermission/GetAllV3` (legend: C=create R=read U=update D=delete A=approve J=reject P=print/download N=notification V=viewAll T=transfer O=report F=financial E=export I=import).

| Menu (id)                  | Raw flags   | Decoded                                                                                         | Used for                                                                 |
| -------------------------- | ----------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| HRMS (78)                  | R           | read                                                                                            | See HRMS in Workspace                                                    |
| Holiday Management (79)    | CRUDN       | create, read, update, delete, notification                                                      | Holidays, import                                                         |
| Attendance Management (80) | CRUDAJENVO  | create, read, update, delete, approve, reject, export, notification, viewAll, report            | Check in, manual, approvals, team, monthly summary / report              |
| Leave Structure (87)       | CRUD        | create, read, update, delete                                                                    | Leave types, structures, assignments                                     |
| Leave Management (81)      | CRUDAJNVO   | create, read, update, delete, approve, reject, notification, viewAll, report                    | Apply, approve / reject, cancellation requests, team leaves, team report |
| Salary Management (82)     | CRUDAJENVOF | create, read, update, delete, approve, reject, export, notification, viewAll, report, financial | Calculate, advance, approve, mark paid, team report, view amounts        |
| Salary Structure (83)      | CRUD        | create, read, update, delete                                                                    | Templates                                                                |
| Employee Management (84)   | CRUF        | create, read, update, financial                                                                 | Per-employee salary config (no delete)                                   |
| HRMS Settings (85)         | CRUD        | create, read, update, delete                                                                    | Settings, branches (inferred: branches sit here)                         |
| Shift Management (95)      | CRUDAEINV   | create, read, update, delete, approve, export, import, notification, viewAll                    | Shift/rotation templates, assignments (no reject flag)                   |

UI matrix columns (Role Permissions step): ADD, VIEW, EDIT, DELETE, APPROVE, REJECT, DOWNLOAD, REPORT, VIEW ALL, NOTIFICATION, TRANSFER, FINANCIAL. The HRMS category has 57 cells.

Behaviour implied:

- **viewAll** separates "My" views from "Team" views (Team Attendance, Team Leaves, Team Salary).
- **approve / reject** gate Attendance Approvals, Leave Approvals (including cancellation requests) and salary approval.
- **export** on Attendance Management and Salary Management gates the monthly report / team salary exports (inferred mapping); **import** and **export** on Shift Management gate bulk shift assignment import/export (inferred — no import screen captured).
- **report** on Attendance, Leave and Salary Management gates the monthly attendance, team leave and team salary reports.
- Shift Management has **approve** but no **reject**; what is approved there is not captured.
- **financial** on Salary Management / Employee Management gates seeing amounts (inferred).
- **notification** decides who receives push notifications for new requests (see module 13).

HRMS default set for HRMS-only members: HRMS read; Holiday read; Attendance create/read/notification; Leave create/read/notification; Salary read.

---

## Relationships

- → depends on **01 Organization/Identity/Access**: Team Members (employees), member type Normal/HRMS, designations, role permissions, subscription grant for HRMS Team Members, login timezone.
- → depends on **03 Projects/Structure**: project-site geo-fences reference projects; `my-fences` uses the employee's project assignments (inferred).
- → depends on **12 Settings**: Back Dated Entry Control (HRMS group: Attendance, Leave, Holiday), timezone, currency.
- ← used by **11 Reports/Dashboards**: HRMS dashboard, Projects home check-in banner, monthly attendance report, team leave report, team salary report.
- ← used by **13 Chat/Notifications**: push notifications for leave/attendance approvals (per-module notification flag).
- ↔ distinct from **08 Labour & Vendor Attendance**: site labour attendance (Present/Half Day/Absent/On Leave/Holiday + OT) and wages are not HRMS; do not merge the tables.
- ↔ **07 Payments & Accounting**: legacy salary "Mark as Paid" does not appear to post a Transaction (not captured); see open questions.

---

## Reports & exports

| Report                     | Source                            | Notes                                                                  |
| -------------------------- | --------------------------------- | ---------------------------------------------------------------------- |
| Attendance monthly summary | `hrms/attendance/monthly-summary` | Per employee per month counts                                          |
| Monthly attendance report  | `hrms/attendance/report/monthly`  | Team, month                                                            |
| Team today                 | `hrms/attendance/team-today`      | Live status                                                            |
| Team leave report          | `hrms/leaves/report/team`         |                                                                        |
| Leave balances (team)      | `hrms/leave-balances/team`        |                                                                        |
| Leave credit history       | `hrms/leave-balances/accruals`    |                                                                        |
| Team salary report         | `hrms/salaries/report/team`       |                                                                        |
| Salary slip                | `hrms/salaries`                   | Per employee per month (PDF — inferred, follows module 11 conventions) |
| Holiday sample / import    | `hrms/holidays/sample`, `/import` | `.xlsx`                                                                |
| HRMS dashboard             | `hrms/dashboard`                  | See module 11                                                          |

---

## Rebuild recommendations

1. **Statutory rates as dated configuration, not template literals.** PF wage ceiling (₹15,000; ₹21,000 proposed, not notified), PF 12% + 12%, ESI wage ceiling ₹21,000 (₹25,000 PwD) and 0.75% / 3.25% shares should be effective-dated company-level rates that templates reference, not numbers typed into each salary template ([research §2, Labour and welfare](../research/market-and-compliance.md)). Keep the legacy per-template override for non-standard cases.
2. **Applicability thresholds.** ESI applies at 10+ employees (20 in some states) and PF at 20+ (extended by the Social Security Code); warn when headcount crosses the threshold and the structure has PF/ESI off (research §2).
3. **ESI eligibility per employee per contribution period**: an employee whose gross exceeds the ESI ceiling should not have ESI deducted; compute it rather than relying on the template's "ESI Applicable" switch (research §2).
4. **Employer contributions on the slip and in the register** (PF 12% employer, ESI 3.25%) so the run produces challan inputs; legacy only shows employee deductions.
5. **Professional Tax by state slab** instead of a flat "PT amount per month": PT varies by state and salary slab (inferred from the research's general guidance to model state-notified values as dated configuration).
6. **Electronic wage slips and records**: Labour Codes require electronic wage slips and records (OSH rules, research §2). Generate an immutable PDF payslip per run and keep it.
7. **Attendance register cum muster roll**: emit the combined register (Ease of Compliance Rules 2017) for HRMS staff as well as site labour (research §2, Registers).
8. **Audit trail** on every attendance edit, missed checkout, backdated entry, leave approval, balance adjustment and salary recalculation: who, when, before/after, reason. Legacy captured approver remarks only.
9. **Lock months after salary approval**: an approved run freezes attendance and leave for that month; corrections go through an adjustment in the next run.
10. **Explicit state machines** for AttendanceEntry, LeaveRequest and SalaryRun (diagrams above) with optimistic concurrency so two approvers cannot double-approve.
11. **Salary payout → accounting**: "Mark Salaries as Paid" should create payment-out Transactions against a company bank/cash account (module 07) so salary shows in the ledger.
12. **Advance salary recovery schedule**: record advance, then recover in N instalments in future runs, visible on the slip.
13. **Fences**: store fence as point + radius in metres; record raw GPS accuracy with each check-in; allow a "selfie"/face option later (Onsite sells GPS + face attendance as an add-on — research §1).
14. **Offline check-in queue** with device timestamp + GPS, synced later and flagged for approval when out-of-fence (research §4 item 2, offline-first).
15. **Leave year**: make the leave year configurable (calendar vs financial year April–March) and label balances "26-27" style when FY is used.
16. **Holidays per branch/state**: national vs state festival holidays differ; allow holiday lists per branch (inferred need for multi-state companies).
17. **Keep HRMS separate from site labour** in the schema, but share the muster/register export code.

---

## Decisions for the build

M3 answered every open question below in [ADR CM-0012](../adr/CM-0012-hrms-product-decisions.md). Statutory figures follow [ADR CM-0008](../adr/CM-0008-statutory-figures-are-dated-tables.md). Numbers in brackets point at the CM-0012 decision.

**Built in the M3 foundation (CM-302, CM-303)**

- **Where things live.** One context, `hrms` (`construction_hrms`, API `/api/construction/hrms/...`, screens under Human Resources → HRMS at `/app/hrms` (ADR CM-0034)). Every M3 table exists from CM-302; later tickets add code, not tables. Team Members, Projects and Designations are read through ports (`src/hrms/application/ports.ts`) implemented with plain reads of the organization and projects tables. A member is a Team Member id (`member_id`).
- **HRMS Settings** (menu `hrms.settings`): defaults are the legacy values (GPS disabled, 15 min grace, 8 h day, 4 h half day, Monday–Friday, 1 approval level, calendar leave year, carry forward, accrual and auto salary off). Grace 0–120 whole minutes; working hours above 0 and at most 24; half-day hours above 0 and below the working hours (two decimals each); working days unique ISO weekdays, at least one; approval levels 1 or 2; carry-forward cap 0 or more, required only when carry forward is on; the auto salary day is 1–28 (not 31, so it exists every month), required only when auto calculation is on. A switched-off value is cleared. The **PT state** is a GST state code, chosen in Settings (not taken from the Company address, which has no state field). The whole form is saved at once (`POST …/settings/update`, like every other update in the app) with `updatedAt` → 409 `HRMS_SETTINGS_CHANGED`.
- **Leave ledger signs** (ADR CM-0004): credits are positive (initial, accrual, carry forward, released, restored), debits negative (reserved, used); an adjustment has a reason. Applying reserves; approval releases the reservation and posts `used`; rejection or withdrawal releases; an approved cancellation restores. An accrual period, a year's initial credit and a year's carry forward are posted once (unique indexes).
- **Professional tax slabs** can differ for men and women (Maharashtra), so the member's gender sits on their salary configuration; without it the general slab applies (ADR CM-0008).
- **Money on salary slips** is integer paise per column; one member's month fits 32 bits, and totals across members are summed in SQL as `bigint` (ADR CM-0004).

**Branches, holidays and shifts (CM-304 … CM-307)**

1. A fence radius is 25–5,000 whole metres; coordinates keep 6 decimals.
2. A point is inside a fence when its distance is at most the radius plus the device's accuracy (accuracy allowance capped at 50 m; missing accuracy counts as 0); the boundary is inside.
3. When several fences match, the nearest centre is the matched fence.
4. One live site fence per Project; office branch names are unique per Company (ignoring case); a fence's kind never changes.
5. Member links ("Members who check in here") exist only for office branches; removing a branch removes its links, so those members fall back to every office branch.
6. `my-fences` needs `hrms.attendance` read; the other branch routes use `hrms.settings`.
7. Holiday name ≤ 80 characters, description ≤ 500, year 2000–2100.
8. Adding a holiday passes the Back-dated Entry check for `holiday`; editing or deleting checks the old date and, if it changes, the new one. Holidays are not month-locked.
9. Holiday import: `.xlsx` only, ≤ 2 MB and 400 rows; dates `YYYY-MM-DD` or `DD/MM/YYYY`; Optional Yes/No (blank = No); duplicates, existing dates and back-dated rows are row errors; the import adds every row or none. It needs `create` (Holiday Management has no import flag).
10. A shift's working hours cannot exceed its length; start equal to end is a 24-hour shift; a shift that crosses midnight belongs to the day it starts; names ≤ 60 characters.
11. Rotations: Week has 7 slots from Monday, Month 31 slots from day 1 (days a month lacks are skipped), Custom Cycle 2–12 slots counted from the assignment's start; at least one slot is a shift. The slot decides whether a day is a working day; a Week Off slot carries the Settings hours and no overtime.
12. A template named by a live rotation slot or by any assignment cannot be deleted (409); deactivating hides it from pickers and keeps existing rotations and assignments working.
13. A new assignment closes the latest one the day before it starts; the same start date replaces it (a correction); an earlier start is refused (`SHIFT_ASSIGNMENT_BEFORE_LATEST`). Assignments are all-or-nothing across the chosen members and refused in a locked month.
14. With no assignment (or a missing template) a member works the Settings day, shown as "Standard".
15. A non-optional holiday wins over a week off; an optional holiday stays a working day.

**Attendance (CM-308, CM-309)**

1. GPS disabled: a location is stored if the phone sends one, with the nearest matching fence; no approval.
2. Record only: a check-in inside a fence needs no approval; outside every fence, without a location or with no fence configured, it is accepted as pending and marked out of fence. The screen asks for a location and checks in without one if it is refused.
3. Required: no location is `LOCATION_REQUIRED`; no fence is `OFFICE_LOCATION_NOT_CONFIGURED`; outside is `OUTSIDE_FENCE` with the nearest fence and how far outside.
4. A check-in belongs to the Company date it happens on, except one before the end of the previous day's midnight-crossing shift, which belongs to that day.
5. Check Out closes the open entry of its own date (or of the previous date for a midnight-crossing shift, within 24 h); otherwise `ATTENDANCE_OPEN_FROM_EARLIER_DAY`, or `NO_OPEN_ATTENDANCE`. The check-out location is stored but never refused.
6. A missed checkout is only for an entry left open on an earlier day: after the check-in, within 24 h of it, not in the future, with a reason (3–500 characters); it goes to approvals; the month lock applies, the back-dated check does not.
7. A back-dated day is before today, passes the Back-dated Entry check for `hrms_attendance`, may cross midnight (equal times refused), needs a reason, may not overlap the member's other non-rejected entries (touching is allowed), and goes to approvals.
8. Approve and reject are separate flags; only a pending entry can be decided (`ATTENDANCE_NOT_PENDING`, `ATTENDANCE_CHANGED` when stale); nobody decides their own entry except the Owner (`ATTENDANCE_SELF_APPROVAL`); a rejection needs a reason. A rejected open entry no longer blocks check-in.
9. Day status counts only closed entries that need no approval or are approved: Present at the shift's working hours, Half Day at its half-day hours, else Absent. Holiday wins over week off, which wins over leave, which wins over hours. Work on a holiday or week off keeps that status and counts every hour as overtime. A half-day leave reports the other half as present or absent.
10. Overtime hours are always shown, with whether the day's shift pays them. Late = first non-rejected check-in after shift start plus grace; a member on the Settings "Standard" day has no start time and is never late.
11. In the monthly summary and Excel, days after today are listed but not counted.
12. Team Today states: checked in, checked out, not checked in, on leave, holiday, week off; an entry left open on an earlier day is flagged "Open from earlier".
13. Permissions on `hrms.attendance`: read → today; create → own check-in, check-out, missed checkout and back-dated day; View All → Team Today; approve / reject → approvals; report → monthly summary; export → Excel. The summary and Excel show everyone with View All, otherwise only the member's own row.
14. The monthly Excel (Summary and Days sheets) is a direct download built in the hrms context; there is no PDF version.
15. HRMS check-in is on My Attendance only. The card on the Projects home was removed: the bar on every page is a Project's Check-In, not HRMS attendance ([ADR CM-0076](../adr/CM-0076-own-check-in-on-every-page.md)).
16. Every change is audited with before/after and the reason; check-in and check-out both keep coordinates (6 decimals), accuracy and the matched fence.

**Leave (CM-310 … CM-313)**

1. Seeds: Casual Leave 12 days upfront; Compensatory Off (0, paid) and Loss of Pay (0, unpaid) have no credit; Maternity 182, Privilege Leave 15 and Sick 7 are credited monthly on day 1 at 15.17, 1.25 and 0.58 days; only Privilege Leave carries forward (up to 15); every seed needs approval and none allows advance use. Existing Companies got the seeds by migration, skipping names they already had.
2. A leave type in a live structure, a ledger entry or a request cannot be deleted (`LEAVE_TYPE_IN_USE`); deactivate it instead. Seed types can be edited and deactivated.
3. A monthly type needs a yearly limit above 0 and a monthly credit no larger than it; the credit day is 1–28.
4. Without a structure a member gets every active type at its yearly limit. The structure used is the one in force today within the leave year, else the first assignment starting in that year.
5. Initialise posts an `initial` entry on the balance's start (the later of the year start and the assignment date): the full entitlement for upfront types, 0 otherwise; no pro-rating; it is idempotent.
6. Accrual credits each month from the balance's start up to today (never past the year end) once the accrual day has come, once per month, capped at the entitlement; the last credit is cut short (Maternity's December credit is 15.13).
7. Accrual runs only when the Settings switch is on ("Accrue now" answers `LEAVE_ACCRUAL_DISABLED`); the scheduled route (`CRON_SECRET`) skips such Companies and is safe to run daily.
8. Carry forward = min(unused, type cap, Company cap), posted once when the new year is initialised or accrued; pending requests of the old year count as taken; nothing is carried when the old year has no entries.
9. Balance adjustments (how Comp Off is credited) need non-zero days (two decimals), a reason of at least 3 characters, and cannot take a balance below 0.
10. A request stays within one leave year (`LEAVE_SPANS_YEARS`), covers at most 366 calendar days; "max consecutive days" counts leave days; the back-dated guard checks the first day; the month lock is checked on apply, decisions and cancellation requests.
11. Two requests may share a date only as a Morning and an Afternoon (`LEAVE_OVERLAPS`).
12. Unpaid types skip the balance check; advance use may go below zero by the credits still to come this year; pending days count as taken.
13. A type that needs no approval is approved at once, and cancelling it is immediate.
14. Approve and reject are separate flags (either shows Approvals); nobody decides their own request except the Owner; at level 2 the approver must differ from level 1 (except the Owner); racing approvers get one success and one 409 `LEAVE_REQUEST_CHANGED`.
15. Withdraw (pending) and request cancellation (approved) are open to the member, whoever applied, or anyone with View All, and need create; refusing a cancellation needs a reason and the request stays approved.
16. Leave screens show only what the caller may do (`GET /leaves/options`).

**Salary structures, employee salary and the salary calculation (CM-314, CM-315, CM-316, CM-318)**

1. A structure either has one balancing component (other percentages total ≤ 100%; fixed amounts are checked against each member's base) or is all percentages totalling exactly 100% (`SALARY_COMPONENTS_NOT_100_PERCENT`).
2. Percentage components round half up to the paisa; without a balancing component the last component absorbs the rounding so components always sum to the base.
3. Component ids survive edits so member overrides stay attached; overrides for removed components are dropped; the balancing component cannot be overridden.
4. PF applicable needs at least one component that counts for PF wage (`PF_WAGE_COMPONENTS_REQUIRED`).
5. Proration: each component earns monthly × payable days ÷ days in month (half-day steps). The absent and unpaid deductions are what proration took off, split in proportion.
6. PF wage is the earned PF components only, never overtime; capped at the structure ceiling or else the table's; employee % from the structure or else the table; employer % always from the table; EPS is the table's EPS % on min(PF wage, table ceiling); EPF = employer − EPS.
7. Rounding: earnings and overtime half up to the paisa; PF, EPF, EPS half up to the rupee; ESI up to the next rupee.
8. ESI is on gross earnings including overtime, only when the structure has ESI on and the member is eligible for the contribution period (gross ≤ ceiling at its start; exactly ₹21,000 is eligible). The PwD ceiling and the low-wage exemption are not modelled.
9. PT is the structure's flat amount (only in a month with earnings), else the Settings state slab on gross earnings and gender; no state means no PT.
10. Overtime pay = 2 × full-month gross ÷ days in month ÷ that day's shift working hours, rounded per day; all overtime hours are reported, paid hours separately.
11. Net is never negative: advance recovery is cut first, then other deductions, then PT, and the cut is shown as a shortfall. PF and ESI are never cut.
12. Day counts are in 0.5 steps and together cannot exceed the month; days not accounted for are paid.
13. A structure used by a live member configuration cannot be deleted (`SALARY_STRUCTURE_IN_USE`); an inactive structure stays on existing members but cannot be given to new ones; names are unique (`SALARY_STRUCTURE_NAME_TAKEN`).
14. Employee salary configurations are effective-dated: the same start date updates in place, a later one adds a row (history kept), an earlier one is refused (`EFFECTIVE_FROM_BEFORE_CURRENT`).
15. Save All is all or none; stale rows return 409 `EMPLOYEE_SALARY_CHANGED` with `details.memberIds`; other errors carry `details.memberId` (and `field`).
16. Employee Management: a Not Set member needs create, a configured one update; amounts are null without Financial, and sending amounts without Financial is refused; without Financial a member can still change structure, start date, gender, UAN and ESI IP.
17. An HRMS Team Member is sent from the Projects home to Human Resources → HRMS (Workspace → HRMS until ADR CM-0034).

**Salary run (CM-316, CM-317)**

1. A month is calculated from attendance's day counts. Days after the Company's today are not counted, so they are paid. Days before the member's first salary configuration starts are never paid and show as "Before joining".
2. Only Team Members who have joined are calculated. Those who have not joined, are not Configured or whose salary starts later are listed with the reason; removed members are not calculated.
3. A month can be calculated once it has started (`SALARY_MONTH_IN_FUTURE`). Calculate replaces Calculated slips and keeps Approved and Paid ones; recalculating one slip checks `updatedAt` (`SALARY_SLIP_CHANGED`) and refuses an approved one (`SALARY_SLIP_NOT_CALCULATED`).
4. ESI eligibility uses the full-month gross (no overtime, no proration) of the member's first regular slip in the contribution period, or this month's when there is none yet.
5. An advance is a `SalaryAdvance` record plus a Paid advance slip; it needs create and Financial, the member must be Configured, and nobody pays one to themselves except the Owner.
6. Advance recovery starts in the advance's own month (or the next, if that month is already approved); each instalment is amount ÷ instalments rounded up to the paisa; what net pay could not take stays outstanding, so recovery runs past the planned instalments until done. 1–24 instalments, at most ₹2 crore.
7. Approval (all or none) is refused on one's own slip except for the Owner (`SALARY_OWN_SLIP`) and twice (`SALARY_SLIP_ALREADY_APPROVED`); each approval writes the member's month lock.
8. Mark Paid needs update and an Approved slip (`SALARY_NOT_APPROVED`, `SALARY_ALREADY_PAID`); Cash or Bank, a date not after today, an optional reference (≤ 100 characters). Approve and Mark Paid take at most 500 slips per call.
9. My Salary shows the member's own Approved and Paid slips with amounts; others' amounts are null without Financial; downloading another member's payslip needs View All and Financial.
10. A regular slip's payslip PDF is stored once (after approval or on its first download) as a `stored_files` row of kind `payslip` and never replaced; advance slips have no payslip. Payslips embed Noto fonts so Indian scripts and ₹ print.
11. The slip's statutory snapshot keeps the member's name, designation, UAN and ESI IP number as of calculation. Employer EPF (A/c 1) and EPS are kept apart.
12. Automatic calculation runs for last month on or after the salary day, as `system`, only when that month has no run yet; one Company failing does not stop the others (`CRON_SECRET` route).
13. The team salary Excel has three sheets: Team salary (with totals), Advances and Not calculated; amounts are blank without Financial.

**HRMS dashboard (CM-319)**

1. The dashboard needs `hrms.hrms` read; each section needs its own flag and is hidden without it: team snapshot, breakdown and trend (attendance View All), approvals (approve or reject on attendance or leave), team leaves (leave View All), holidays (`hrms.holidays` read); the member's own day, balances and requests show to every Team Member with attendance or leave read.
2. Today's breakdown and the trend follow the day status; today only, someone checked in right now counts as Present; "Absent" today includes everyone not checked in yet.
3. The trend covers the last 14 Company dates including today; today's bar equals today's breakdown.
4. Tiles: Present today (present + half day), On leave (half-day leave included), Not checked in, Employees (active Team Members, the Owner included).
5. Pending approvals list only what the caller can decide now, oldest first, at most 5; upcoming team leaves run 14 days and include pending requests; the next 4 holidays are shown with optional ones flagged.
6. The former Workspace HRMS tile showed "Present today x of y", "On leave" and "To approve" to members with View All, their own day otherwise, and stayed a plain link without HRMS access. It is gone: HRMS is a group of Human Resources at `/app/hrms` (ADR CM-0034), and the HRMS Dashboard shows those figures.

**PF / ESI exports and polish (CM-320)**

1. The PF ECR follows EPFO's ECR 2.0 file structure (unchanged by the 2025 revamp): 11 fields separated by `#~#`, no header, CRLF line ends, whole rupees rounded half up, refund of advances 0.
2. EPF wage is the PF wage after the ceiling; EPS wage and EDLI wage are capped at the statutory ceiling.
3. NCP days = days in the month − payable days, rounded down (EPFO allows no half days); a member paid nothing gets every day.
4. A month can be exported only when it has a regular slip and none is still Calculated (`SALARY_MONTH_NOT_APPROVED`). Exports need export and Financial on `hrms.salaries`.
5. The `.txt` holds members with a UAN; the Excel adds a "Missing UAN" sheet. UAN and IP number come from the slip, or the current salary configuration when the slip has none.
6. The ESI export covers slips where ESI was deducted: "MC upload" (the six template columns), "Contributions" (with shares and totals), "Missing IP Number" and "Reason codes". Days paid round up; reason code is 0; last working day is blank (exits are not recorded). ESIC wants `.xls`, so the sheet says to save it as Excel 97-2003 before uploading.
7. Team Salary has an Export menu: Team salary (Excel), PF ECR (.txt / Excel) and ESI contribution (Excel), the statutory items disabled until the month is approved, with a note counting members missing a UAN or IP number.
8. A 403 on an HRMS page shows "You don't have access to {page}" under the tabs; loading shows a skeleton.
9. Crons run daily: leave accrual 00:30 UTC (06:00 IST) and automatic salary calculation 01:00 UTC (06:30 IST).

## Open questions (answered in CM-0012)

1. Full enum for `gps_requirement` (only 0 = Disabled observed). Is there an "optional / record only" mode? → CM-0012 §1
2. Full attendance day status enum (only Absent = 3 observed). → CM-0012 §2
3. Does a normal on-fence check-in ever need approval, or only manual / missed checkout entries? → CM-0012 §3
4. How does `my-fences` resolve: branch assignment per employee, projects assigned, or all fences? → CM-0012 §4
5. Leave year: calendar or financial year? When does carry forward run? → CM-0012 §6
6. `accrual_mode` values (from `leave-types/accrual-options`)? → CM-0012 §7
7. Do multi-level leave approvals have named approvers per level (reporting manager chain) or any holder of `approve`? → CM-0012 §5
8. Can a Pending leave be withdrawn by the employee without manager action? → CM-0012 §8
9. How are Compensatory Off credits earned (worked on holiday → credit)? → CM-0012 §9
10. Is an advance salary recovered automatically in the next run? → CM-0012 §15
11. Does "Mark Salaries as Paid" create accounting entries? → CM-0012 §16
12. Are salary components fixed amounts or percentages of CTC/Basic? → CM-0012 §12
13. Is overtime paid in HRMS salary, and at what rate (shift "Overtime Allowed" exists; payslip shows Overtime Hrs)? → CM-0012 §14
14. Does the Optional Holiday require employee selection, and is there a cap? → CM-0012 §11
15. Are HRMS employees ever also site labour (e.g. supervisors counted on worksheets)? → CM-0012 §18
