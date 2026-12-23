# CM-0076 — Every Employee who signs in checks themselves in and out, from a bar on every page

- Status: accepted (2026-12-23, the owner asked for it)
- Date: 2026-12-23
- Amends: [CM-0043](CM-0043-site-check-in.md) §8 and question 1 (an entry was recorded by whoever held the device, with Attendance Create), [CM-0058](CM-0058-attendance-list-and-check-in-without-a-project.md) §3 (Employees Read under no Project); replaces rule 15 of [`modules/10`](../modules/10-hrms.md) (the Projects home card)
- Relates to: [CM-0012](CM-0012-hrms-product-decisions.md) (HRMS check-in), [CM-0062](CM-0062-office-staff-become-employees.md) (every sign-in is an Employee)

## Context

An Employee checked in on their Project in the morning saw nothing afterwards that said so, or that they still had to check out. The one reminder was a card on the Projects home. It said only "Not checked in", went away after a check-in, needed an HRMS permission, and read HRMS attendance, where a Project's Check-In is never written. Checking out meant finding themselves in the Project's search, with Attendance permission.

The owner asked for a bar at the top of every screen that cannot be closed, with Check In or Check Out, whichever is next, for every Employee who signs in.

## Decision

### 1. The bar

- It is above every page under `/app`, in both menu layouts and on a phone: a toast 56 px high, pinned while the page scrolls, with no close button. It takes its own space, so it covers nothing at the top of a page.
- It says **Not checked in**, **Checked in since 7:53 am** or **Checked out at 5:02 pm**, with the Project, and has one button: **Check Out** while they are in, else **Check In**.
- The button opens the camera screen of CM-0043, front camera first, over the page they are on, and comes back to it.
- It shows nothing to someone with nothing to record: an Inactive Employee, one who has not joined yet, or anyone in a Company that is read-only (its plan ended, or it waits to be deleted).

### 2. No permission is needed for yourself

- The signed-in Employee may read and record **their own** check-in without Attendance or Employees permission. It is the same entry, on the same routes: photo required, the server's time, the location compared with the Site fence, their day marked Present and its wage posted.
- Anybody else's check-in needs the permissions it did. So does voiding an entry, one's own included.
- They must be on the Project that day, or on none.

### 3. Which Project

- On one Project, that one; on none, no Project. On several, Check In asks which, because that Project's day is marked and paid. It never guesses from the page.
- An Employee checks themselves in at one place at a time: a second one is refused with `ALREADY_CHECKED_IN` until they check out of the first. Somebody with Attendance permission can still record them at both.
- A Check In that can no longer be closed (left open for 16 hours, its Project deleted, or they were taken off it) does not count.

### 4. The API

`GET …/attendance/check-ins/me`. `POST …/check-ins`, `…/person` and the two photo routes let the signed-in Employee through for themselves.

### 5. The card on the Projects home is removed

Next to the bar it would say "Not checked in" to someone who is. HRMS → Attendance → My Attendance is unchanged.

## Consequences

- An Employee marks their own day Present and so posts their own wage. The photo, the time, the location and **Outside fence** are what a supervisor has to check it with; a wrong entry is voided as before.
- The bar writes the Project register, not HRMS attendance. Someone paid from HRMS still checks in on My Attendance for their salary. Joining the two registers stays a later decision (CM-0043, question 5).
- The Owner is an Employee, so they see it too.
- A page's own sticky bar starts at `--page-top` (`globals.css`), below what the shell pins.

## Considered options

- **Giving every Role Attendance Create:** it would let everyone check in everyone else on their Projects.
- **Reading HRMS attendance in the bar:** the Employees who asked for this are on Projects and have no HRMS entries.
- **Floating over the page:** it would hide the first 56 px of every page, with no way to close it.
