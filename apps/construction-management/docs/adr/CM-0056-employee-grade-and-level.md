# CM-0056 — An Employee may have a Grade and a Level

- Status: accepted (2026-12-19, the owner asked for it)
- Date: 2026-12-19
- Amends: [CM-0055](CM-0055-employees-replace-labours-and-site-engineers.md) §1 (two more optional fields on the Employee)
- Relates to: [CM-0035](CM-0035-labour-reports-to-and-labour-categories-in-masters.md) (Labour Categories), [CM-0050](CM-0050-role-department.md) (a small list with a delete guard)

## Context

The owner keeps a grade sheet: eight grades, G1 (senior management) to G8 (helper), each with four levels by experience. Their Employee sheet has a "Grade Level" column (`G7-L1`) that the import ignored, because the app had nowhere to put it.

India has no single grading standard for private companies. Central government staff are on the 7th Pay Commission's pay levels, minimum wages go by skill (unskilled, semi-skilled, skilled, highly skilled), and each private company writes its own grades. So the list has to be the Company's own.

## Questions the owner answered

| Question                                    | Answer                                                          |
| ------------------------------------------- | --------------------------------------------------------------- |
| Does a Grade belong to the Role?            | **No, to the Employee.**                                        |
| Must every Employee have a Grade and Level? | **No, both are optional,** on Add and on Edit.                  |
| Which grades?                               | The owner's own **G1 to G8, each L1 to L4**, as a starting set. |

## Decision

### 1. Grades are the Company's list, with Levels inside

- A **Grade** has a name (`G7`, at most 20 characters, unique in the Company ignoring case) and an optional description (`Skilled worker`).
- A **Level** belongs to one Grade: a name (`L1`, unique in its Grade) and an optional experience guide, free text (`Under 1 year`). At most 20 Levels in a Grade; a Grade may have none. Levels are added, changed and removed with their Grade, in one save.
- Both sort by name, numbers in order (G2 before G10).
- A Company starts with no Grades. **Add standard grades** on the empty page makes the owner's G1 to G8, 32 Levels in all, ready to rename or delete. It is offered only while the Company has none (409 `GRADES_EXIST`).

### 2. The Employee has an optional Grade, and an optional Level in it

- `employees.grade_id` and `employees.grade_level_id`, both nullable. A Level needs its Grade, and is always one of that Grade's: a composite foreign key and a check hold this in the database, not only in the app.
- On the form, **Grade** and **Level** follow Department and Role in the Role assignment card, with no asterisk. Level is off until a Grade is chosen and lists only its Levels; changing the Grade clears it.
- On Edit, leaving `gradeId` or `gradeLevelId` out of the request keeps the stored one, so older callers do not clear it; `null` clears it. A new Grade without a Level clears the old Grade's Level.
- 400 `GRADE_NOT_FOUND`, `GRADE_LEVEL_NOT_FOUND` and `GRADE_LEVEL_WITHOUT_GRADE`, each on its field.
- The Employees list shows them as `G7-L1` and filters by Grade.
- A Grade is a label. It does not set or check the wage, the Role, what they may do, or the experience typed on the Employee.

### 3. Excel

- The template, import and export have a **Grade Level** column, after Role, written as the owner writes it: `G7-L1`, or `G7` for a Grade alone. Blank means none. An unknown one is the row error `GRADE_LEVEL_NOT_FOUND`. The template's Lists sheet offers every choice.
- The sheet's other grade columns (experience range and suggested salary) are still ignored.
- The Company backup lists each Employee's Grade and Level.

### 4. A Grade or Level in use cannot be deleted

- 409 `GRADE_IN_USE` and `GRADE_LEVEL_IN_USE`, with `{ employeeCount }`, while live Employees are on it. Inactive Employees count; deleted ones do not.
- The check and the save cannot race: an Employee save reads the Grade `FOR SHARE` in its transaction, and a Grade save updates the row before counting Employees in its own.

### 5. Where it lives and who may change it

- Human Resources → Staff → **Grades** (`/app/staff/grades`), after Vendor.
- Grades have no menu of their own in the Permission Matrix: they follow **Employees** (`masters.labours`). Read shows them; Create, Update and Delete there allow the same on Grades. No Role changes.
- Tables `construction_labour.grades` and `construction_labour.grade_levels`; API `/api/construction/labour/grades`.

## Consequences

- Existing Employees have no Grade until someone sets one.
- Suggested pay per Level is not stored: the owner's sheet calls its amounts planning estimates, not approved wages. Linking a Grade to a wage or to an HRMS salary structure is a later decision.
- Office Staff (Team Members) have no Grade; they are a different record.

## Considered options

- **The Grade on the Role:** one Role spans several. In the owner's sheet, people on the Labour Role are G7-L1, G7-L2 and G8-L1, and a Role also decides access, which a promotion should not change.
- **One flat list of `G7-L1`, `G7-L2`, …:** simpler, but renaming G7 would mean four edits, and filtering by Grade would mean matching text.
- **Grades seeded in every Company, like Labour Categories:** would put one owner's structure in Companies that did not ask for it. The button gives it to those who want it.
- **A Grades menu in the Permission Matrix:** every existing Role would need a decision about it, for a list that only people who edit Employees use.
