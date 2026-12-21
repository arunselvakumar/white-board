# CM-0061 — Wings and Amenities are removed, and Bookings with them

- Status: accepted (2026-12-21, the owner asked for it)
- Date: 2026-12-21
- Supersedes: [CM-0013](CM-0013-projects-structure-product-decisions.md) §1 (Project Type no longer picks a structure), §3 (Phases, Wings, Floors and Units), §5 (Amenities and Common Developments), and the Wing and Amenity parts of §7 (LocationRef); [CM-0022](CM-0022-sales-crm-product-decisions.md) §7 (Bookings), §8 (unit sales details and unit import), and the booking parts of §1, §6, §10 and §11
- Relates to: [CM-0020](CM-0020-project-sidebar-menu.md) (the Project menu's Setup group), [CM-0059](CM-0059-menus-follow-the-role.md) (menus follow the Role)

## Context

A Project's **Setup** menu had **Wings** (Phases → Wings → Floors → Units of a building) and **Amenities** (the Project's Amenities and Common Developments, picked from Masters → Amenities). Site entries (worksheets, equipment usage, hindrances, tasks, issues, inspections, purchase and material requests, purchase orders, stock) could be located at a Wing, its Floors and Units, or at an Amenity or Common Development.

The owner does not need either feature now and asked to remove them, with their pages, code and tables. Sales was built on Wings: a booking sells a Unit, the Units tab lists each Unit's sales details, and an inquiry can be interested in a Wing. The owner chose to remove those too rather than keep Wings for Sales alone.

## Decisions

### 1. Wings go: Phases, Wings, Floors and Units

The Wings menu item, its pages (list, Add Wing, Edit Wing, the Wing chart), its API under `/api/construction/projects/projects/{id}/wings` and `/phases`, the generator and editor, and the `projects.wings` (Create Wing) menu of the Permission Matrix are removed. The tables `phases`, `wings`, `floors` and `units` and the `wing_type` and `floor_kind` enums are dropped.

### 2. Every Project is laid out in Locations

Project Type no longer decides between Wings and Locations. It stays as a description of the work. The **Locations** module shows on every Project for anyone who may read `projects.locations`, whatever the Project Type.

### 3. Amenities and Common Developments go

The Project's Amenities page and menu item, Masters → Amenities, their API (`/api/construction/masters/amenities`, a Project's `/developments`), the seed list each new Company got, and the `masters.amenities` and `masters.common_developments` menus are removed. The tables `development_types` and `development_projects` and the `development_kind` enum are dropped.

### 4. A site entry's location is a Location or nothing

`LocationRef` keeps only `{ type: "location", locationId }`. The location picker offers the Project's Locations only.

Entries that were located at a Wing, Floor, Unit, Amenity or Common Development keep their row and lose the location (the owner's choice over keeping an unresolvable reference). Their `updated_at` is unchanged. Each cleared location is kept in an audit event (`site_location.cleared`).

### 5. Sales keeps Inquiries; Bookings and Units go

The **Bookings** module (booking list, new booking, booking detail, the Units tab and chart, unit import), its API, the `sales.bookings` (Booking Details) menu, booking notifications, the Booking Report, the bookings backup module, the backdated-entry rule for bookings, and the booking sections of the Sales and Project dashboards are removed. The tables `bookings`, `booking_events` and `unit_profiles` are dropped, and booking files are deleted.

Inquiries stay with their history, follow-ups, tasks and files. "Interested In" is the unit type in words only. **Close as Converted** still closes the inquiry; it no longer picks a Unit or creates a booking, and Reopen no longer waits for a booking to be cancelled.

### 6. Removed data is kept in the audit log

Every migration that deletes data first writes what goes to `audit_events`, as for CM-0055: each Company's Phases and Wings with Floors and Units (`wings.removed`), its Amenities and Common Developments with their Projects (`amenities.removed`), each booking with its history and file names (`booking.removed_with_wings`), each Company's unit sales details, each inquiry's dropped Wing, unit and booking links, each Role's dropped permissions, and each backdated policy's Booking rule. Booking notifications and Booking Report runs are deleted without a record, since they are not business records.

Stored booking files are not removed from storage by the migration; nothing points at them any more.

### 7. Settings that named the removed modules are cleaned

Role permission rows for `projects.wings`, `masters.amenities`, `masters.common_developments` and `sales.bookings`, the policy's `booking` rule, hidden-tile rows and tile-order entries for the `wings`, `amenities` and `bookings` modules are removed. Project module keys stay stored keys: the three are retired, and must not be reused for something else.

## Consequences

- One migration per schema (ADR-0030), applied in order: clear site locations (site work, tracking, procurement), then drop Sales, Projects and Masters tables, then clean Organization, Messaging and Reporting rows. They cannot be rolled back except from a database backup; the audit events are a record, not a restore.
- Backups made before this change still contain Wings, Amenities and Bookings parts; new backups cannot ask for them.
- A form left open on an old entry that still sends a Wing or Amenity location gets a 400 asking for a Location.
- If Wings or Bookings come back, they come back as a new design; the dropped migrations' history and these audit events show what they were.

## Considered options

- **Hide the menu items, keep the code and tables.** Rejected: the owner asked for the code and tables to go.
- **Remove Amenities only and keep Wings for Sales.** Offered; the owner chose to remove Wings, and Bookings with them.
- **Keep old site entries' Wing or Amenity locations as stored references.** Rejected: nothing could show their names once the tables are gone; the owner chose to clear them, with the audit record kept.
