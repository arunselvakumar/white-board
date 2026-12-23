# CM-0068 — An Employee's Previous Experience is a list of companies with dates

- Status: accepted (2026-12-22, the owner asked for it); §2 and §3 amended by [CM-0075](CM-0075-leaving-date-and-experience-here.md)
- Date: 2026-12-22
- Amends: [CM-0055](CM-0055-employees-replace-labours-and-site-engineers.md) §1 (Experience was one typed number)
- Relates to: [CM-0056](CM-0056-employee-grade-and-level.md) (a Level's usual experience stays a guide)

## Context

An Employee had one field, **Experience (years)**, typed in the Work card. The owner wants to record where each person worked before, as LinkedIn does: a button that adds a company with a start and an end date, in a card of its own, with the total worked out for each Employee. The joining date was already on the form, and required.

## Decision

### 1. Each company is a row

- `construction_labour.employee_experience`: `company_name` (at most 100 characters), `start_date` and `end_date`, all required. At most 30 for an Employee.
- The end is on or after the start (also a database check) and on or before the joining date. The start is after the date of birth, when that is given.
- They are saved with the Employee, as a set: `previousExperience` on Add and Edit. Left out of an edit, they stay; an empty list removes them. A refused one is a 400 that names its row and field in `details.row`.

### 2. The total is worked out, never stored

- `totalExperienceMonths` is in whole months, first and last days included. Time at two companies at once counts once; days left over from separate periods are added together, 30 to a month.
- It is the experience **before joining**. Time with this Company is not in it.

### 3. The typed years stay for those whose companies are not known

- **Experience (years)** moves to the Experience card and shows only while no company is listed. Years already saved, and those from the Excel import, are kept and still count as the total.
- Once a company is listed the typed years are cleared: the dates say it.

### 4. The form, Excel and backup

- The **Experience** card is after Details on Add and Edit Employee, latest company first, with **Add Experience** and the total.
- The Excel template and import keep the one **Experience (Years)** column. The export fills it with the total, in whole years.
- The Company backup lists each Employee's companies and dates.

## Consequences

- An export imported again brings back the years, not the companies.
- Moving the joining date to before a listed end date is refused until that company's date is changed.

## Considered options

- **A JSON column on the Employee:** no table, but no date checks in the database and harder to report on.
- **Dropping the typed years:** would lose what is already saved, and a mason often cannot name every company.
- **Counting time with this Company in the total:** the app keeps no leaving date, so it would keep growing for people who left.
