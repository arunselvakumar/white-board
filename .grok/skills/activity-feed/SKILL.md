---
name: activity-feed
description: Make what a Construction Management feature does show in the Feed and on the Project's Activity. Use whenever a command, table, menu or screen is added or changed in apps/construction-management that creates, updates, approves, deletes, downloads or signs something, or when an entry reads badly, is missing, shows too much, or shows to the wrong people.
---

# Activity: the Feed and a Project's Activity

ADR CM-0082 (and CM-0080, CM-0038). The Feed (`/app/feed`) and a Project's Activity (`/app/projects/[id]/activity`) are read from the audit trail. **You never write an entry; you write an audit event and give it words.** Both pages, comments, grouping, filters and who may see it follow.

## Every new feature

1. **Audit the command**, in its own transaction, with `recordAudit` (`src/shared-kernel/audit.ts`):

   ```ts
   await recordAudit(tx, {
     workspaceId,
     actorUserId: by,
     action: "snag_photo.approved", // <kind>.<past verb>
     entityType: "snag_photo",
     entityId: id,
     before: { status: "pending" },
     after: { status: "approved", name: "SP-12", projectId },
   });
   ```

   - `projectId` in the payload puts it on that Project's Activity.
   - `name` or `number` names it once the row is gone.
   - `before` and `after` with the same keys let the entry say what changed.

2. **Word the kind** in `RECORD_KINDS` (`src/reporting/domain/record-changes.ts`): its area, **the menu whose View shows it**, and its name from `CONTEXT.md`. `null` for the menu means the Owner only.

3. **Word the action**, if its verb is new: `PLAIN_VERBS` when "approved Purchase Order X" reads well, `VERBS` for another wording of that verb, `ACTIONS` for a whole phrase. Read it after a name: "Priya Raman …". Not news (a pin, bookkeeping)? `HIDDEN_ACTIONS`, with the reason.

4. **Say where its name and Project are** in `src/reporting/infrastructure/record-directory.ts`, when it has a table.

5. **Give it a page to open** in `app/app/_components/feed/feed-record-links.ts`, when it has one.

6. **A field worth showing** goes in `src/reporting/domain/changed-fields.ts`. Put it in `SHOWN_VALUES` only when both values may be read by everyone who holds View.

Then run `bun run test -- src/reporting` in `apps/construction-management`. `record-changes.test.ts` fails for a kind nobody listed, a menu that does not exist, a Project record without a Project, and an action nobody worded.

## Where it shows

| What happened                                                                 | Feed | Project's Activity |
| ----------------------------------------------------------------------------- | ---- | ------------------ |
| A record of a Project (task, purchase order, payment, attendance…)            | yes  | yes                |
| People joining or leaving a Project, Check In, Check Out                      | yes  | yes                |
| The Company's own records (Masters, Employees, Roles, Accounts, settings)     | yes  | no                 |
| A person's account: name, mobile, Role, password, sign-in, devices, downloads | yes  | no                 |

`isProjectKind` decides it, by area. A Company-level kind in a Project area goes in `COMPANY_RECORDS`.

## Never

- An amount, rate, pay, bank detail, ID number, password or code in an entry. They may be in the audit payload; do not list them in `changed-fields.ts`. A mobile or email: that it changed, not the number.
- A new feed table, or a second list of events for one feature.
- A check on who may see it in the component. `record-scopes.ts` does it on the server, from the menu.
- White Board staff signed in as a customer (ADR CM-0029).
- A record of what one Company's member did in another Company.

## Something that is not a change to a record

Signing in, passwords and devices go through `AccountActivityHandlers` (`src/organization/application/account-activity.ts`); a download through `recordDownload`. Add to these before making another way in. Recording must never fail the request it is about.

## Test it

One HTTP test beside the route that the event is written, with its `projectId`. Add to `feed.http.test.ts` only when the rule itself changes (who sees it, where it shows). `test/feed.ts` has `audited()` to write an event.
