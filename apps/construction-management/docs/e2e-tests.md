# End-to-end tests

Construction Management's Playwright tests (ADR [CM-0031](adr/CM-0031-end-to-end-tests.md)), module by module. **@pr** tests run on every pull request and merge to `main` (at most 40); the nightly run takes every test. @mobile tests also run on a phone viewport.

```sh
docker compose up -d                               # Postgres and Mailpit
bun run --cwd apps/construction-management test:e2e:build   # production build into .next-e2e
bun run --cwd apps/construction-management test:e2e:pr      # the @pr tests
bun run --cwd apps/construction-management test:e2e         # every test
```

174 tests, 38 tagged @pr, 13 also on a phone.

## Sign-in, sign-up and onboarding

| Test                                                                                                                   | Tags            | Spec                      |
| ---------------------------------------------------------------------------------------------------------------------- | --------------- | ------------------------- |
| should land on Projects with the new Company active, when a new User signs up by email and creates a Company           | **@pr**         | `sign-up.spec.ts`         |
| should neither reveal nor replace the account, when someone signs up with an email that already has one                |                 | `sign-up.spec.ts`         |
| should open Create Company, when a signed-in User with no Company opens Choose Company                                 |                 | `sign-up.spec.ts`         |
| should refuse a wrong password and then sign in, when the Owner signs in by email                                      | **@pr**         | `sign-in.spec.ts`         |
| should return to the page that was asked for, when a signed-out visitor opens a deep link and signs in                 | **@pr**         | `sign-in.spec.ts`         |
| should ask for a new password first, when a member signs in by mobile with the password the Owner set                  | **@pr** @mobile | `sign-in.spec.ts`         |
| should say what is wrong and who resets the password, when a mobile number is mistyped or its password forgotten       |                 | `sign-in.spec.ts`         |
| should keep a member on Change password, when they try to open the app before choosing their own password              |                 | `sign-in.spec.ts`         |
| should end the session, when the Owner signs out from the account menu                                                 | **@pr**         | `sign-out.spec.ts`        |
| should sign in with the new password, when the Owner resets it with the emailed code                                   |                 | `forgot-password.spec.ts` |
| should stay in the same Company and sign every other device out, when an Owner of two Companies changes their password |                 | `change-password.spec.ts` |
| should say what is wrong and keep the old password, when the current password or the confirmation does not match       |                 | `change-password.spec.ts` |
| should change the password from the account menu, when a member's Role only opens Projects                             | @mobile         | `change-password.spec.ts` |
| should show only the chosen Company's Projects, when a User of two Companies picks one and then switches               | **@pr**         | `choose-company.spec.ts`  |
| should show the impersonation banner on every page and end on Stop, when support staff sign in as a customer           | **@pr**         | `sign-in-as.spec.ts`      |

## Staff and Roles

| Test                                                                                                                                       | Tags    | Spec            |
| ------------------------------------------------------------------------------------------------------------------------------------------ | ------- | --------------- |
| should show the invitee as Active, when the Owner invites by email and they join from the emailed link                                     | **@pr** | `staff.spec.ts` |
| should add an Active staff member with their salary on the chosen Project and Role, when the Owner adds staff with a mobile and a password |         | `staff.spec.ts` |
| should list the invitee under Joining Pending with a shareable link, when the invitation is not accepted yet                               |         | `staff.spec.ts` |
| should show the invitation as Declined, when the invitee declines it                                                                       |         | `staff.spec.ts` |
| should take away the Company's Projects, when the Owner deletes a member                                                                   |         | `staff.spec.ts` |
| should find a staff member by name, when the Owner searches Staff                                                                          |         | `staff.spec.ts` |
| should keep every Role and list the Employee under each, when the Owner adds one with several Roles                                        |         | `staff.spec.ts` |
| should make the member choose a new password, when the Owner sets one for them                                                             |         | `staff.spec.ts` |
| should ask for a new password at sign-in, when the Owner removes an unused sign-in and turns it on again with another password             |         | `staff.spec.ts` |
| should say on Edit that the password was not set, when the Employee removed before had chosen their own                                    |         | `staff.spec.ts` |
| should say on Edit that only the mobile signs them in, when someone else already has the Employee's email                                  |         | `staff.spec.ts` |
| should show a view-only member just their Project, without Add buttons or admin menus, when their Role only grants Project View            | **@pr** | `roles.spec.ts` |
| should open on HRMS without Projects in the menu, when a member's Role is HRMS Staff                                                       |         | `roles.spec.ts` |
| should give a member new menus, when the Owner adds a grant to their Role                                                                  | **@pr** | `roles.spec.ts` |
| should add a Role with the ticked permissions, when the Owner duplicates a seed Role and edits the copy                                    |         | `roles.spec.ts` |
| should remove an unused custom Role, when the Owner deletes it                                                                             |         | `roles.spec.ts` |
| should list everyone on a Role with their other Roles, when the Owner clicks its Employee count                                            |         | `roles.spec.ts` |
| should list the rest of a Role's Employees, when the Owner clicks Load more                                                                |         | `roles.spec.ts` |
| should show how many are on a Role but not who, when a member may not read Employees                                                       |         | `roles.spec.ts` |

## Company, Settings, subscription and profile

| Test                                                                                                         | Tags    | Spec                      |
| ------------------------------------------------------------------------------------------------------------ | ------- | ------------------------- |
| should activate the plan and list a tax invoice, when the Owner pays for Basic                               | **@pr** | `subscription.spec.ts`    |
| should refuse a new Project with the plan's message, when the Company has used every Project its plan allows | **@pr** | `plan-limits.spec.ts`     |
| should keep the GSTIN, PAN, address and logo, when the Owner saves the Company profile                       |         | `settings.spec.ts`        |
| should preview the next number with the new prefix, when the Owner adds a Sequence ID rule                   |         | `settings.spec.ts`        |
| should show the plan-ended banner and refuse new Projects, when the Company's plan has ended                 |         | `settings.spec.ts`        |
| should refuse a member's site diary dated before the back-dated limit, when the Owner sets one               |         | `settings.spec.ts`        |
| should keep the new name, contact and photo, when a User edits their profile                                 |         | `profile.spec.ts`         |
| should show the Aadhaar masked and reveal it only with the emailed code, when a User adds theirs             |         | `profile.spec.ts`         |
| should schedule the Company for deletion and cancel it again, when the Owner confirms with the emailed code  |         | `company-account.spec.ts` |
| should make the member the Owner, when the Owner transfers ownership with the emailed code                   |         | `company-account.spec.ts` |
| should email the Owner a link to the full backup, when they generate one with the emailed code               |         | `company-account.spec.ts` |
| should draw the app dark, when the User picked the dark theme                                                |         | `theme.spec.ts`           |

## Masters

| Test                                                                                                      | Tags | Spec                   |
| --------------------------------------------------------------------------------------------------------- | ---- | ---------------------- |
| should offer the new Labour Category on a Labour and list the new Site Engineer, when the Owner adds them |      | `masters.spec.ts`      |
| should list the Supplier with its GSTIN and the Material with its unit, when the Owner adds them          |      | `masters.spec.ts`      |
| should list the new entry, when the Owner adds one to Material Categories                                 |      | `master-lists.spec.ts` |
| should list the new entry, when the Owner adds one to Measurement Units                                   |      | `master-lists.spec.ts` |
| should list the new entry, when the Owner adds one to Tags                                                |      | `master-lists.spec.ts` |

## Labour and vendors

| Test                                                                                                                      | Tags            | Spec                       |
| ------------------------------------------------------------------------------------------------------------------------- | --------------- | -------------------------- |
| should owe the day's wage, when the Owner adds a Labour and marks them Present                                            | **@pr** @mobile | `labour.spec.ts`           |
| should owe half the wage, when a Labour is marked Half Day                                                                |                 | `labour.spec.ts`           |
| should clear the balance, when the Owner pays a Labour what they are owed                                                 | **@pr**         | `labour.spec.ts`           |
| should mark the Labour Present and owe the day's wage, when they are checked in with a photo                              | **@pr** @mobile | `check-in.spec.ts`         |
| should clear the day and owe nothing, when the Labour's only check-in entry is voided                                     |                 | `check-in.spec.ts`         |
| should show the Check In with its photo and place on the Labour's and the Project's Activity, when a Labour is checked in |                 | `check-in.spec.ts`         |
| should open the Labour's page, when the Owner clicks anywhere on their row on Teams                                       |                 | `check-in.spec.ts`         |
| should show the Check In and the Project on a Vendor's and a Site Engineer's Activity tab, when they are checked in       |                 | `check-in.spec.ts`         |
| should check an Employee in and out from the bar on any page, when their Role has no Attendance permission                | @mobile         | `own-check-in.spec.ts`     |
| should ask which Project, when the Employee is on several                                                                 |                 | `own-check-in.spec.ts`     |
| should stay at the top without covering the page, when the page scrolls                                                   |                 | `own-check-in.spec.ts`     |
| should move the Labour and keep the history, when the Owner transfers them to another Project                             |                 | `labour-records.spec.ts`   |
| should open the photo large, when the Owner clicks it on the Employee's page                                              |                 | `employee-records.spec.ts` |
| should total the experience and keep it on Edit, when the Owner adds an Employee with previous companies                  |                 | `employee-records.spec.ts` |
| should stop the experience on the leaving date, when the Owner deactivates an Employee                                    |                 | `employee-records.spec.ts` |
| should add every row, when the Owner imports Labours from the filled-in sample sheet                                      |                 | `labour-records.spec.ts`   |
| should leave an inactive Labour off the attendance sheet, when the Owner deactivates them                                 |                 | `labour-records.spec.ts`   |
| should owe the Vendor heads × rate, when the Owner adds a Vendor with a rate card and records a day                       |                 | `vendors.spec.ts`          |

## HRMS

| Test                                                                                                   | Tags            | Spec                      |
| ------------------------------------------------------------------------------------------------------ | --------------- | ------------------------- |
| should show the member as in today, when they check in from their phone                                | **@pr** @mobile | `hrms-attendance.spec.ts` |
| should send the check-in to Approvals as Outside Fence, when a member checks in far from their branch  |                 | `hrms-attendance.spec.ts` |
| should take the days off the balance, when a member applies for leave and the Owner approves it        | **@pr**         | `hrms-leave.spec.ts`      |
| should leave the balance as it was, when the Owner rejects a leave request                             |                 | `hrms-leave.spec.ts`      |
| should give the member a payslip PDF, when the Owner calculates, approves and pays last month's salary |                 | `hrms-salary.spec.ts`     |
| should show the holiday under Upcoming holidays, when the Owner adds one                               |                 | `hrms-calendar.spec.ts`   |
| should count the member as present on the HRMS Dashboard, when they have checked in                    |                 | `hrms-calendar.spec.ts`   |

## Projects and Locations

| Test                                                                                                            | Tags    | Spec                    |
| --------------------------------------------------------------------------------------------------------------- | ------- | ----------------------- |
| should open the new Project's dashboard and list it on Projects, when the Owner adds a Project                  | **@pr** | `projects.spec.ts`      |
| should group Projects under their client, when a Project names a client                                         |         | `projects.spec.ts`      |
| should list the Locations in order, when the Owner divides an Infrastructure Project                            |         | `project-setup.spec.ts` |
| should show the Location on the map with its address, when the Owner tags it where they stand                   |         | `project-setup.spec.ts` |
| should move the pin and then take the Location away, when the Owner edits it                                    |         | `project-setup.spec.ts` |
| should open Locations to a member as far as their Role allows, when the Owner ticks View and then Add and Edit  |         | `project-setup.spec.ts` |
| should keep the pin the Owner chose, when the device finds its location later                                   |         | `project-setup.spec.ts` |
| should offer to copy the GPS again, when the pin moves after it was copied                                      |         | `project-setup.spec.ts` |
| should show the description of a Location without a pin, when it is from before addresses                       |         | `project-setup.spec.ts` |
| should drop a module from the Project menu, when the Owner hides it                                             |         | `project-setup.spec.ts` |
| should put the Project first on Projects, when the Owner pins it                                                |         | `project-setup.spec.ts` |
| should keep the client and contract details, when the Owner edits the Project                                   |         | `project-setup.spec.ts` |
| should show the drawing in its album and in the Gallery, when the Owner uploads a drawing                       | **@pr** | `project-files.spec.ts` |
| should keep a PDF and refuse a program, when the Owner uploads Project documents                                | **@pr** | `project-files.spec.ts` |
| should list the report under its material, when the Owner uploads a testing report                              |         | `project-files.spec.ts` |
| should let a Site Engineer who signs in see the Project, when the Owner adds them under its Site Engineers      |         | `resources.spec.ts`     |
| should add everyone listed, when the Owner ticks Select all on a Role's tab                                     |         | `resources.spec.ts`     |
| should put every party listed on the Project, when the Owner ticks Select all in a party's Edit pop-up          |         | `resources.spec.ts`     |
| should hold an Add to 500 and lock the list while it saves, when the Owner ticks more Employees than that       |         | `resources.spec.ts`     |
| should show an Employee with their Role in both Activity feeds, when the Owner adds them on the Project's Teams | **@pr** | `resources.spec.ts`     |

## Procurement and inventory

| Test                                                                                                                   | Tags    | Spec                           |
| ---------------------------------------------------------------------------------------------------------------------- | ------- | ------------------------------ |
| should put the received quantity in stock, when a Purchase Request becomes a Purchase Order and its goods are received | **@pr** | `procurement.spec.ts`          |
| should print the PO as a PDF and count what arrived, when only part of the order is received                           |         | `purchase-orders.spec.ts`      |
| should take the quantity out of stock, when the Owner records material consumed                                        |         | `inventory.spec.ts`            |
| should put the goods in stock, when the Owner records a Goods Receipt without a Purchase Order                         |         | `inventory.spec.ts`            |
| should move stock to the other Project, when a Material Transfer is approved and delivered                             |         | `inventory.spec.ts`            |
| should bill the next Purchase Order from the new default address, when the Owner adds a billing address                |         | `procurement-settings.spec.ts` |
| should drop a field from the Goods Receipt form, when the Owner hides it in GRN fields                                 |         | `procurement-settings.spec.ts` |

## Daily site work

| Test                                                                                                                   | Tags            | Spec                 |
| ---------------------------------------------------------------------------------------------------------------------- | --------------- | -------------------- |
| should move the Task's progress, when a Daily Worksheet records work done against it                                   | **@pr**         | `worksheets.spec.ts` |
| should make a Daily Progress Report PDF with the day's diary, when the Owner writes the diary and generates the report | **@pr** @mobile | `site-diary.spec.ts` |
| should list an open hindrance with its cause and hours lost, when the Owner records one                                |                 | `hindrances.spec.ts` |

## Finance

| Test                                                                                    | Tags    | Spec                       |
| --------------------------------------------------------------------------------------- | ------- | -------------------------- |
| should move the account balance, when the Owner records money in and money out          | **@pr** | `finance.spec.ts`          |
| should bill the Supplier for a Goods Receipt and clear it, when the Owner pays the bill | **@pr** | `finance.spec.ts`          |
| should move money between the Company's accounts, when the Owner records a Transfer     |         | `finance-accounts.spec.ts` |
| should take a Labour's wage out of the cash account, when the Owner pays them in cash   |         | `finance-accounts.spec.ts` |
| should list an approved Other Expense under its category, when the Owner records one    |         | `finance-accounts.spec.ts` |

## Tasks, issues and inspections

| Test                                                                                                          | Tags    | Spec                  |
| ------------------------------------------------------------------------------------------------------------- | ------- | --------------------- |
| should show the Task In Progress at the percent reported, when the Owner adds a Task and updates its progress | **@pr** | `tracking.spec.ts`    |
| should close the issue, when the assignee posts a photo, marks it solved and the Owner verifies it            | **@pr** | `tracking.spec.ts`    |
| should draw the dated Tasks on the Gantt chart, when the Owner opens Gantt                                    |         | `tracking.spec.ts`    |
| should reopen a closed issue with the reason, when the Owner finds the work redone badly                      |         | `tracking.spec.ts`    |
| should raise a snag from the rejection, when the inspector rejects an Inspection Request                      |         | `inspections.spec.ts` |
| should offer the new Issue Category on a new issue, when the Owner adds one in Masters                        |         | `inspections.spec.ts` |

## Dashboards, reports and notifications

| Test                                                                                               | Tags    | Spec                      |
| -------------------------------------------------------------------------------------------------- | ------- | ------------------------- |
| should count today's labour, open issues and the amount due, when the Projects have them           | **@pr** | `dashboard.spec.ts`       |
| should list what happened on both of a member's Projects and on no other, when they open the Feed  |         | `feed.spec.ts`            |
| should show the Owner a Task as added and open it, when they filter the Feed by Type               |         | `feed.spec.ts`            |
| should show the Owner a comment in the Feed, when a member writes it on the Project's Activity     |         | `feed.spec.ts`            |
| should show the Owner who signed in, and not on a Project's Activity, when a member opens the app  |         | `feed.spec.ts`            |
| should ring the member's bell and mark it read, when the Owner assigns them an issue               | **@pr** | `notifications.spec.ts`   |
| should put a ready Excel workbook in Downloads, when the Owner generates Central Labour Attendance |         | `central-reports.spec.ts` |

## Sales CRM

Bookings and Units were removed by ADR [CM-0061](adr/CM-0061-remove-wings-and-amenities.md).

| Test                                                                                                    | Tags    | Spec            |
| ------------------------------------------------------------------------------------------------------- | ------- | --------------- |
| should show the inquiry as Converted, when a quick-added inquiry is followed up and closed as Converted | **@pr** | `sales.spec.ts` |
| should reopen a lost inquiry, when the Owner closes it as Lost and reopens it                           |         | `sales.spec.ts` |
| should list the new Funnel Stage, when the Owner adds one in Inquiry settings                           |         | `sales.spec.ts` |

## Marketing

ADR [CM-0040](adr/CM-0040-marketing-context-role-and-own-entries.md).

| Test                                                                                                                                                                       | Tags            | Spec                         |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- | ---------------------------- |
| should show Marketing with its four entries and open its Dashboard, when a member on the Marketing Role signs in                                                           | **@pr** @mobile | `marketing.spec.ts`          |
| should leave Marketing out of the main menu, when a member's Role has no Marketing menu                                                                                    |                 | `marketing.spec.ts`          |
| should show every Marketing entry, when the Owner opens Marketing                                                                                                          |                 | `marketing.spec.ts`          |
| should count a member's completed Visit on their Dashboard and show none for last month, when a member on the Marketing Role logs a Visit                                  | **@pr**         | `marketing.spec.ts`          |
| should add a Prospect Company with its primary Contact and move it to Lost with a reason, when a member on the Marketing Role uses Companies                               | **@pr** @mobile | `prospect-companies.spec.ts` |
| should list only a member's own Prospect Companies and not a colleague's, when the Role has no View all                                                                    |                 | `prospect-companies.spec.ts` |
| should find a Prospect Company by its Contact's mobile and refuse a second company with the same name, when the Owner searches and adds                                    |                 | `prospect-companies.spec.ts` |
| should open New Project with the client name filled in and list the saved Project on the company, when the Owner wins a Prospect Company and creates its Project           |                 | `prospect-companies.spec.ts` |
| should add the new companies and report the duplicate, when the Owner imports Prospect Companies from the Excel template                                                   |                 | `prospect-companies.spec.ts` |
| should plan a Visit, complete it with the person met, add a note and move the company to Contacted, when a member on the Marketing Role visits                             | **@pr** @mobile | `visits.spec.ts`             |
| should show a past planned Visit as Missed and list only a member's own Visits, when the Role has no View all                                                              |                 | `visits.spec.ts`             |
| should reschedule a planned Visit keeping the old time, then cancel it with a reason, when the Owner changes plans                                                         |                 | `visits.spec.ts`             |
| should add a site photo and a PDF to a Visit and open the photo, when a member on the Marketing Role logs what they saw                                                    |                 | `visits.spec.ts`             |
| should find today's Visit on the calendar and check in with the phone's location, when a member on the Marketing Role reaches the site                                     |                 | `visits.spec.ts`             |
| should group a member's Follow-ups as Overdue and Today, and offer to log the visit once a Visit Follow-up is done, when a member on the Marketing Role works through them |                 | `follow-ups.spec.ts`         |
| should save a Next Follow-up with a Visit as it is completed, when a member on the Marketing Role finishes a Visit                                                         |                 | `follow-ups.spec.ts`         |
| should set a Marketing Person's monthly target and reassign their company to a colleague, when the Owner manages the Marketing Team                                        |                 | `marketing-team.spec.ts`     |
