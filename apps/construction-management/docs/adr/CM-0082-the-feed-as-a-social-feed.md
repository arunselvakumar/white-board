# CM-0082 — The Feed reads like a social feed: people first, comments, sign-ins, and the same on a Project's Activity

- Status: accepted (2026-12-24, the owner approved the design)
- Date: 2026-12-24
- Amends: [CM-0080](CM-0080-feed.md) §2 (recorded changes were the Owner's only) and §4 (the words and the ten-area filter), [CM-0038](CM-0038-project-staffing-and-activity-feeds.md) §4 (a Project's Activity held people and check-ins only)
- Relates to: [CM-0044](CM-0044-check-ins-in-the-activity-feeds-and-teams-rows-open-profiles.md) (check-in entries), [CM-0003](CM-0003-permission-matrix.md) (View and View all), [CM-0021](CM-0021-reporting-notifications-backups-product-decisions.md) §4 (reporting reads other contexts' tables), [CM-0029](CM-0029-sign-in-as-a-customer.md) (White Board staff signed in as a customer)

## Context

The first Feed was a table of facts: "Purchase Order PO-0142 approved", with who did it in small print. The owner found it dull and asked for a feed people would read: like a social feed, with comments, and with sign-ins, so that whoever has the Feed knows what is happening in the organisation. "Think of it more like an audit log, but readable in feed format." What it shows about a Project should be on that Project's Activity too, and every new feature should keep to that.

## Questions the owner answered

| Question                                      | Answer                                                                                                |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Who sees recorded changes?                    | Everyone with the Feed, each only what their Role lets them view. Sign-ins need View on Team Members. |
| Do White Board staff sign-ins (CM-0029) show? | No.                                                                                                   |
| What goes to a Project's Activity?            | Everything about that Project. A name, mobile or password change is the Feed's only.                  |

## Decision

### 1. An entry starts with the person

"**Priya Raman** approved Purchase Order PO-0142", not "Purchase Order PO-0142 approved". Someone's own record is "their": "updated their profile". An action whose doer is not known, such as a wrong password, is about the person instead: "Someone tried to sign in as Ravi".

`record-changes.ts` has the words. An action reads well by its last part (`approved`), or gets a phrase of its own. A unit test fails for an action nobody worded.

### 2. What changed, and what a Project's Activity has

- An update says what changed: "Role: Site Engineer → Planning Engineer". `changed-fields.ts` lists the fields. Only names, statuses, dates and Roles are shown before and after; a mobile or an email is "Mobile changed", without the number. **Amounts, bank details and ID numbers are never listed**, so the query never returns them.
- A Project's Activity is the Feed for one Project: people joining and leaving, check-ins, and every change to a record on the Project (tasks, issues, worksheets, purchases, stock, payments, inquiries, attendance marked there). The entries, their ids and their comments are the same on both.
- **The Feed only:** the Company's own records (Masters, Employees, Roles, Accounts, Central Stores, Equipment, settings), people's accounts and sign-ins, even when such a change was made from a Project.

### 3. Who sees what

Whoever may open the record sees what happened to it, and nobody else:

- The kind of record names the menu that shows it. A Member needs **View** on it.
- A Project's records: only on the Projects they are on.
- Where the menu has **View all** and they do not hold it: only what they did themselves, as in that menu's list.
- A kind that no menu shows (the Plan, downloads), or that nobody has listed yet, is the Owner's only.
- Signing in, passwords and people's accounts: **View on Team Members**.
- The Owner sees everything.

This is why the Feed can be given to any Role. The page and the route still need Feed View and Project View (CM-0080 §2).

### 4. Sign-ins and passwords are recorded

New in the audit trail, as actions on the Team Member: signed in, signed out, own password changed, password reset with the emailed code, a wrong password, another device or all other devices signed out.

- **A sign-in belongs to the Company the session opens**, the first time it opens it. A User in two Companies does not show one of them that they work in the other. A password is the User's own, so every Company of theirs is told.
- A session that replaces another after a password change is not a new sign-in.
- A wrong password is recorded once in ten minutes for a person, and never for an address nobody has. It is written after the answer is sent, so the time an answer takes tells nothing.
- White Board staff signed in as a customer are not recorded here; CM-0029 keeps its own record.
- Recording never fails a sign-in: an error is logged and the request goes on. The IP address is not kept; the browser and system are ("Chrome on Android").

### 5. Layout, Types and folding

- Work is a card. Signing in and passwords are one quiet line between the cards.
- Types are buttons: All, Site work, Materials, Payments, People, Check-In, Sign-ins, Sales, Masters and settings. A viewer gets only those that can hold something for them. A Project's Activity has no Sign-ins and no Masters and settings.
- Repeats fold into one entry, for reading only: people checked in at one Project, or signed in, with less than an hour between them; one person updating the same record, or downloading the same file, with less than ten minutes between; an Employee added with a sign-in, which is recorded as three steps. A voided check-in stays on its own. Two entries with comments never share a group.
- Reports and backups downloaded are recorded too (the file's name, never its contents).

### 6. Comments

- Under any entry, on the Feed or on the Project's Activity: one thread. **Whoever sees the entry may read its comments and write one**; to anyone else the entry is 404. A Member without the Feed comments from the Project's Activity.
- Plain text, up to 2,000 characters. No editing. Its writer or the Owner may delete it. Writing needs a live plan.
- Entries are not stored, so a comment names what it is about: the kind of entry and the row behind it. For an entry of many (12 Employees added) it is the entry's one row. It also keeps the kind of record, the Projects and who did it, to count today's comments by the same rules as §3.
- Comments are not entries of the Feed: a feed of comments about the feed is noise.
- Nobody is notified of a comment yet.

### 7. Today, beside the list

On a wide screen: who signed in today, who checked in, how many changes and how many comments, by the same rules. Without Team Members View there is no "Signed in", and without Attendance View no "Checked in".

## Rule for new features

**Every command that changes something a person would want to know about writes an audit event, and its kind and action are worded.** Then it shows in the Feed, and on the Project's Activity when it is about a Project, with nothing else to build. How: the [`activity-feed` skill](../../../../.grok/skills/activity-feed/SKILL.md). `record-changes.test.ts` fails for a kind, a menu, a Project or an action that was forgotten.

## Consequences

- A Project Manager or HR sees what happens in their part of the Company without asking the Owner.
- Whoever holds Team Members View sees when colleagues sign in. The Owner decides who that is, in the Permission Matrix.
- Sign-ins start from the day this ships; the changes go back to the first day.
- An entry's words can improve later without touching data: the audit trail keeps actions, not sentences.

## Considered options

- **Sign-ins in a table of their own:** the audit trail already has the person, the time, the Company and the paging.
- **A sign-in recorded when the session is made:** at that moment no Company is chosen, and telling every Company would show one where else a person works.
- **Comments on the record (the Purchase Order) instead of the entry:** Remarks already do that. A comment here is about what happened.
- **Storing every entry, so a comment has something to point at:** a second copy of the audit trail, empty for everything that happened before.
