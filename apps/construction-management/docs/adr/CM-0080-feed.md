# CM-0080 — Feed: the Activity of every Project in one list, first in the main menu

- Status: accepted (2026-12-24, the owner asked for it)
- Date: 2026-12-24
- Relates to: [CM-0038](CM-0038-project-staffing-and-activity-feeds.md) (what an Activity feed is), [CM-0044](CM-0044-check-ins-in-the-activity-feeds-and-teams-rows-open-profiles.md) (check-in entries need Attendance View), [CM-0059](CM-0059-menus-follow-the-role.md) (menus follow the Role), [CM-0024](CM-0024-new-menus-reach-existing-designations.md) (a new Permission Matrix cell and who gets it), [CM-0021](CM-0021-reporting-notifications-backups-product-decisions.md) §4 (reporting reads other contexts' tables)
- Amended by: [CM-0082](CM-0082-the-feed-as-a-social-feed.md) (2026-12-24): Members see recorded changes too, each by their own View; entries start with the person, take comments and hold sign-ins; a Project's Activity holds its records' changes
- Amends: [CM-0034](CM-0034-hr-main-menu.md) and [CM-0046](CM-0046-departments-menu.md) (the main menu's order)

## Context

Each Project has an Activity page. Someone on six Projects had to open six of them to know what happened. The owner asked for a new first item in the main menu, **Feed**: everything from all the Projects a member is on, in one list; for the Owner, everything in the application; and its own row in the Permission Matrix.

A Project's Activity shows two things: people added, removed and transferred, and Check In and Check Out. "Everything in the application" is much more than that.

## Questions the owner answered

| Question                         | Answer                                                                                                                                                                                                          |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What does the Owner's Feed hold? | **Everything.** Members see today's Project Activity from all their Projects together. The Owner sees that for every Project, and every recorded change: tasks, purchase orders, payments, HR, Roles, settings. |

## Decision

### 1. One page, `/app/feed`

Newest first, grouped by day, 30 entries at a time, with the same rows as a Project's Activity. Filters for Type, Project and dates are kept in the address. Sign-in still lands on Projects.

### 2. Who sees it

- A new menu, **Feed** (`reporting.feed`), with View only, first in the Permission Matrix.
- It also needs **Project** View. The Feed lists Projects' Activity, and Project View is what opens that. Without it the menu, the page and the route all refuse.
- A Member sees exactly what each of their Projects' own Activity shows them: check-in entries only with Attendance View, nothing from a Project they are not on, or from a deleted one they are still assigned to. A transfer to a Project they are not on names it, without a link, as the Project's Activity does.
- Recorded changes are for the **Owner** only. No Role gives them, Admin included, because a change can be about any menu, and each menu has its own View.
- The default Roles with Project View get Feed. The migration gives it to **every** live Role with Project View, a Company's own too. CM-0024 leaves a Company's own Roles alone when a new cell allows something new. This one shows nobody anything they could not already open, and without it a Company with its own Roles would not find the new page. Each Role it changes gets a new version, so a Role form opened before the migration is refused as stale instead of saving the matrix back without Feed.

### 3. Where it is read from

- Nothing new is stored. The labour context answers for many Projects at once what it answered for one. Recorded changes come from the audit trail, which every command already writes.
- What one command did is one entry: the same moment, member, action and kind of record ("12 Purchase Orders approved", with their names).
- A record is shown by the name or number it has **now**, read from its own table with its Project. When the row is gone, the name in the audit entry is used. Reporting may read those tables but not another context's code (CM-0021 §4); `record-directory.ts` is the one list of them.
- Only named fields leave the audit payload: a name or number, the Project, a reason, a remark's text, a file's name, a date. Pay, bank details and ID numbers are in those payloads too, and the query never returns them.
- An index on check-in entries by Company and day keeps the Company-wide read off a full scan.

### 4. How a change reads

- `record-changes.ts` has the words: 90 kinds of record in ten areas (the Owner's Type filter), and how each action reads. A kind or action nobody has worded still shows as plain words. A unit test fails when a command audits a kind that is not listed.
- Left out, because the Feed shows them another way or they are not news: moves between Projects and check-ins (they have their own entries), the attendance a Check In marks, pins and dashboard layouts, what jobs and migrations did, and bookkeeping that goes with a change that is shown.

## Consequences

- The Owner reads in one place what they had to look for module by module.
- Changes recorded before today show too: the audit trail goes back to the first day.
- The Owner's Feed is busy in a large Company. The Type filter is the way through it; nothing is ranked or hidden.
- There is no live update: the page is read when it is opened.

## Considered options

- **A feed table written by every command:** a second record of what the audit trail already holds, empty on the first day.
- **Recorded changes for Members, by their own View on each menu:** more useful to a Project Manager, but every kind of record needs its own rule (own entries, View All, Financial). It can be added kind by kind.
- **Feed as the page sign-in lands on:** not asked for, and Projects is where the work starts.
