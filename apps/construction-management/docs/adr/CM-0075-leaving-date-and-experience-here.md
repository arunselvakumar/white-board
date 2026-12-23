# CM-0075 — An Employee has a leaving date, and Total Experience counts their time here

- Status: accepted (2026-12-23, the owner asked for it)
- Date: 2026-12-23
- Amends: [CM-0068](CM-0068-previous-experience.md) §2 (the total stopped at the joining date), §3 (the typed years' name) and its last considered option
- Relates to: [CM-0055](CM-0055-employees-replace-labours-and-site-engineers.md) (Active and Inactive)

## Context

The Experience card showed the experience someone had when they joined. An Employee typed in with 6 years still read 6 after three years with the Company. CM-0068 left the time here out because the app kept no leaving date, so it would have kept growing for people who left. The owner asked for the total to grow by itself, for the joining date to sit on the same card, and for a leaving date.

## Decision

### 1. A leaving date

- `employees.leaving_date`: the last day with the Company. An Active Employee never has one (also a database check).
- **Deactivate** asks for it, with today filled in. Sent without one, the API takes today. **Activate** removes it.
- It is from the joining date to today, and not before their last attendance day (`LEAVING_DATE_INVALID`, `LEAVING_DATE_BEFORE_ATTENDANCE`). Someone who never came leaves on their joining date, though it is still ahead.
- The attendance rule is checked again where the date is written, under the Employee row lock that attendance writes share. A day after the leaving date is refused with `EMPLOYEE_INACTIVE`, even when it was already being saved as they were deactivated.
- "Today" is the Company's day, in the browser too.
- It is corrected on the Experience card of an Inactive Employee. Blank means nobody knows the day.
- It shows as **Left 30 Jun 2026** on the Employees list and at the top of their page, in the Excel export and in the Company backup.

### 2. Total Experience is before joining plus here

- **Here** runs from the joining date to today, or to the leaving date once Inactive. It is worked out each time and never stored. Without a leaving date an Inactive Employee's time here is not counted.
- Each part is in whole months, and the total is the two added, so the numbers on screen always add up: "9 years (6 years before joining, 3 years here)".
- The API gives `experienceBeforeJoiningMonths`, `experienceHereMonths` and `totalExperienceMonths`, their sum.

### 3. The card

- **Joining date** moves from Basic to Experience.
- **Experience (years)** is now **Experience before joining (years)**. It stays: a mason often cannot name every company, and without it their earlier years would be lost.

### 4. Excel

- **Experience (Years)** in the template, import and export stays before joining. With the time here in it, an imported export would count that time twice.

### 5. People already Inactive

- The migration takes the day they were last marked inactive from the activity log, never before they joined or their last attendance. Someone with no entry there has no leaving date until it is typed.

## Consequences

- `totalExperienceMonths` in the API changed its meaning: `experienceBeforeJoiningMonths` is what it was.
- Someone who left and came back has one joining date, so once they are Active again the time they were away counts as time here. Moving the joining date to the day they came back, with the earlier time listed as a previous company, says it right, unless they have attendance from before.
- A leaving date in the future (a notice period) is not kept: Inactive starts at once.

## Considered options

- **Removing the typed years:** the total would then be only the time here for anyone whose companies are not known.
- **Storing the total and adding to it on a schedule:** a job to keep a number right that the dates already give.
- **A leaving date on the form of an Active Employee:** a second way to make someone Inactive, easy to do by mistake.
