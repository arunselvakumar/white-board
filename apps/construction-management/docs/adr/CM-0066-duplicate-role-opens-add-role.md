# CM-0066 — Duplicate a Role opens Add Role filled in from it

- Status: accepted (2026-12-21, the owner asked for it)
- Date: 2026-12-21
- Amends: [CM-0030](CM-0030-users-and-roles.md) (Duplicate saved a copy at once), [CM-0050](CM-0050-role-department.md) (Duplicate copies the Department with the matrix)
- Relates to: [CM-0016](CM-0016-daily-site-work-product-decisions.md) §9 (Duplicate a Worksheet opens a prefilled form), [CM-0062](CM-0062-office-staff-become-employees.md) §3 (the Owner Role is never copied)

## Context

On Role Management, **Duplicate** in a Role's menu called `POST /roles/{id}/duplicate`, which saved a new Role named "<name> (copy)" at once. The owner then had to find the copy in the list, open it and rename it, and a copy left untouched stayed in the list. The owner asked for Duplicate to open the Add Role screen filled in instead, as Duplicate does for Daily Worksheets.

## Decision

1. **Duplicate opens Add Role** at `/app/staff/roles/new?from=<id>`. Nothing is saved until the user presses **Add Role**, so Cancel leaves no copy behind.
2. The form is filled in from that Role: the name with **" copy"** after it (Accountant → "Accountant copy", cut to fit 100 characters), its Department, its description and its whole Permission Matrix. The user can change any of them. A taken name is refused on save with `ROLE_NAME_TAKEN` on the name field, as on Add Role.
3. Saving is an ordinary `POST /roles` (audited `role.created`). The usual rules hold: the user can only give what they can do themselves (403 `CANNOT_GRANT`).
4. **`POST /api/construction/organization/roles/{id}/duplicate` is removed**, with its handler, the `Role.duplicate` domain method, the "(copy)", "(copy 2)" naming and the `role.duplicated` audit action. Past `role.duplicated` events stay in the audit log.
5. Duplicate still needs Create on Role Management and is still not offered for the Owner Role. A `from` that names the Owner Role opens a blank form.

## Consequences

- One request fewer, and no half-made copies in the Role list.
- The copy carries no link to the Role it came from; the audit shows it as a new Role.

## Considered options

- **Keep the endpoint and open Edit on the copy:** the copy would exist even if the user cancelled.
