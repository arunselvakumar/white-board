# Construction Management

A new construction management product for Indian builders and contractors. Customers start fresh; nothing is imported from other tools. Use these words on screens, in code comments, in tests, and in API descriptions. Derived from the glossary in [`docs/00-overview.md`](./docs/00-overview.md); module specs under [`docs/modules/`](./docs/modules/) define each term in detail.

## Language

### People and tenancy

**Company**:
The tenant. A builder or contractor firm that buys one subscription and invites a team. A User may belong to several Companies and switches between them. In code and in `@repo/auth` a Company is a **Workspace** (Better Auth organization); the id is `workspaceId` (ADR CM-0001, CM-0002).
_Avoid_: organization, tenant, org, firm, account (in UI copy)

**Active Company**:
The Company the current Session is working in. Every API call is scoped to it; it is never sent in a request body.
_Avoid_: current org, selected tenant

**User**:
A person who can sign in: by email and password, by mobile and password, and by mobile OTP once SMS is on (ADR CM-0009, CM-0030). A User exists once, across all their Companies. In a Company, every User who signs in is an **Employee** with **Can sign in** on (ADR CM-0062).
_Avoid_: account, login, customer

**Team Member**:
An **Employee**'s sign-in inside one Company: what they may do (their Role), which Projects they see, their Member Type, and their Join Request or invitation. Every live Team Member belongs to exactly one Employee, and is made, changed and removed only through that Employee's **Sign-in** card (ADR CM-0062). Pickers and lists of people who sign in (tasks, HRMS, Marketing, Paid To…) still say Team Member. There is no Office Staff page any more.
_Avoid_: Office Staff, staff member; User (in UI copy for this record)

**Owner**:
The Team Member who created the Company. Buys and renews the plan, can do everything, cannot be removed. Role `owner` in `@repo/auth`. The Owner is an Employee on the **Owner** Role (under **Management**), which no one else can be given; only the Owner edits that Employee, and it cannot be deleted, made Inactive or lose its sign-in. Transfer ownership moves the Owner Role (ADR CM-0062).
_Avoid_: admin, super admin

**Member**:
Every other Team Member. Role `member` in `@repo/auth`; what a Member may do comes from the Permission Matrix of their Roles, not from the `@repo/auth` role.

**Member Type**:
**Normal** (works on projects) or **HRMS** (attendance, leave and salary only; no projects). Chosen on the Employee's Sign-in card (ADR CM-0062 §2).
_Avoid_: user type, employee type

**Join Request**:
An invitation to a Company as seen by the invitee. Pending until accepted; the Employee's sign-in shows **Joining Pending** until then, with **Share invite link** and **Resend invite** on their page.
_Avoid_: invite request

### Access

**Role**:
A named Permission Matrix in a Company (Admin, Site Engineer, HRMS Staff…), set up on Human Resources → Role Management and given to Employees on their form. Every Employee has one main Role and may hold others besides it (ADR CM-0070); Role Management counts an Employee on each Role they hold. Editing a Role changes access for everyone on it (ADR CM-0030). A Role may be under one **Department**, optionally (ADR CM-0050). The **Owner** Role is fixed: it has no cells ("The Owner can do everything"), cannot be edited, copied or deleted, and is never offered (ADR CM-0062 §3).
_Avoid_: designation, job title, permission template, group

**Permission Matrix**:
Per Role, per Menu, a set of Flags. Decides what the Team Members on that Role see and do. Human Resources and Marketing each have a **switch** in it: while a department is off, the Role gives nothing there, and its ticks are kept (ADR CM-0072).
_Avoid_: ACL, RBAC

**Menu**:
One screen family the matrix controls (`organization.team_members`, `labour.attendance`, `hrms.leave_management`…).

**Flag**:
One right on a Menu: `create read update delete approve reject print report view_all notification transfer financial export import`. **View All** off means "only entries I created". **Financial** off means amounts are hidden.

**Temporary Password**:
A password a Company admin sets on Add User or Edit User. The User must replace it the first time they sign in (ADR CM-0030).
_Avoid_: default password

### Masters and parties

**Masters**:
The Company's reference lists (Work Types, Contractors, Suppliers, Materials, Units, Accounts…). A main-menu area. Employees and Vendors are not Masters: they are under Human Resources (ADR CM-0034). Labour Categories are: Masters → Labour → Categories (ADR CM-0035).
_Avoid_: settings (for these lists), catalog

There is no trade **Department** (RCC, Plumbing…) since ADR CM-0048. Nothing is filed under a trade; **Departments** in the main menu are Human Resources and Marketing (ADR CM-0046).

A **Department** is an office unit of the Company (Accounts, Purchase), kept in **Manage Departments** under Departments (ADR CM-0049). Human Resources, Marketing, Management and Project and Execution are **system Departments**: every Company has them, and they keep their names and are never deleted. **Management** holds the Owner Role (ADR CM-0062 §3) and **Project and Execution** the default Labour Role (ADR CM-0065); neither is one of the Departments menu's pages. A Company adds its own. A **Role** may be under one Department, or none (ADR CM-0050); a Department with Roles under it cannot be deleted. Nothing else is linked to a Department.

**Contractor**:
A party that executes work, labour-and-material or labour-only. Has invoices with TDS. Not a User. Inactive Contractors leave the pickers but stay on their Projects.
_Avoid_: subcontractor

**Supplier**:
A party that sells material. Linked to POs and GRNs. Not a User. Inactive Suppliers leave the pickers but stay on their Projects.
_Avoid_: vendor (for material sellers)

**Vendor**:
A labour-supply party (a gang or mukadam). Attendance is counted per labour category per shift and priced from the Vendor's rate card. Not a User.
_Avoid_: supplier, contractor (for gangs)

**Employee**:
A person on the Company's own roll who works on its Projects, whatever their job (ADR CM-0055): one record for what were Labours and Site Engineers. Their **Role**, and through it the Role's **Department**, says what they are (Project and Execution → Labour or Site Engineer, …). They may hold several Roles (ADR CM-0070): the first is their **Main role**, shown where only one fits, and their sign-in may do what any of them allows. Every Employee has a daily or monthly wage and an OT rate, and is on the attendance sheet of the Projects they work on. Everyone the Company employs is one, office people and the Owner included (ADR CM-0062). A record that may sign in: with **Can sign in** on, they are given a password (**Set a password**) or invited (**Invite them**), and sign in with their mobile or their email; their Role's Permission Matrix says what they may do. May **Report To** another Employee.
_Avoid_: labour, labourer, worker (for the record); staff, Office Staff; Site Engineer (for the record: it is a Role)

**Reports To**:
The Employee an Employee answers to on site, like a helper to the mason or a mason to the Site Engineer. Optional, another active Employee of the Company, never themselves and never a loop (ADR CM-0035, CM-0055).
_Avoid_: manager, reporting manager, boss

**Grade**:
A step in the Company's own pay structure that an Employee may be on, like G7 "Skilled worker" (ADR CM-0056). Each Company keeps its own list under Human Resources → Staff → Grades. Optional, set on the Employee and not on their Role, and only a label: it changes neither their wage nor what they may do. Written with its Level as G7-L1.
_Avoid_: band, rank, pay scale, designation

**Level**:
A step within one Grade, like L1, with the experience it usually needs as a guide. An Employee's Level is always one of their Grade's.
_Avoid_: step, sub-grade

**Previous Experience**:
The companies an Employee worked for before joining, each with a name, a start date and an end date, on the Experience card of their form (ADR CM-0068). Here "company" is any outside firm, never a **Company** of this app.
_Avoid_: work history, employment history, past jobs

**Total Experience**:
How long an Employee has worked: before joining, plus their time with this Company (ADR CM-0075). Before joining is from the dates of their Previous Experience, time at two companies at once counted once, or the whole years typed when the companies are not known. The time here runs from the joining date to today, or to the Leaving Date. Worked out each time, never stored.
_Avoid_: seniority, tenure

**Leaving Date**:
An Inactive Employee's last day with the Company, given when they are deactivated (ADR CM-0075). An Active Employee has none; activating someone again removes it.
_Avoid_: exit date, relieving date, termination date

**Labour Category**:
The trade an Employee or a Vendor's headcount is booked under (Mason, Carpenter, Helper…). Seeded per Company; seed rows can be disabled, not renamed. Kept in Masters → Labour → Categories (ADR CM-0035), and addable from the Employee form.
_Avoid_: skill, trade (for this list)

**Rate Card**:
A Vendor's shifts, each with a rate per day and an overtime rate per Labour Category.
_Avoid_: price list, tariff

**Other Party**:
Any other counter-party — a customer you raise a sales invoice to, a consultant, a lender.

### Projects and their places

**Project**:
A construction job. Almost everything hangs off a Project. One of the three top-level areas (**Projects**).
_Avoid_: site (for the record), job

**Project Type**:
What kind of work a Project is, from a fixed list: Residential, Commercial, Mixed use, Villas / Bungalows, Plotting / Layout, Industrial, Institutional, Infrastructure, Interiors / Renovation, Other. It describes the work only: every Project keeps its places as Locations (ADR CM-0061 §2). Required on a new Project; Projects from before M4 show "Not set" (ADR CM-0013 §1).
_Avoid_: category, project kind, project category

**Budget**:
The Company's own figure for what a Project should cost, in rupees. Shown only to Team Members with the Project menu's Financial flag, like the Order Value; informational until later milestones compare against it (ADR CM-0013 §2).
_Avoid_: estimate, project value, order value (that is the Client's)

**Client**:
Who gave the Company the work on a Project: a name and a mobile on the Project. Not a Party master (yet).
_Avoid_: customer, owner (the Owner is the Company's)

**Contract Details**:
The papers that gave the Company a Project, each optional, in the order they happen: Tender / RFQ reference, Quotation (No. and date), Letter of Award (LOA), Client Order, Agreement, and the Order Value (ADR CM-0010).
_Avoid_: tender details, order details

**Quotation**:
The Company's numbered price offer to the Client, with the date it was issued.
_Avoid_: quote (in UI copy), estimate, bid

**Client Order (PO / WO)**:
The Purchase Order or Work Order the Client issued to the Company, accepting the Quotation. On screens it is "PO / WO". Not the Purchase Order the Company sends a Supplier (PR / PO below).
_Avoid_: purchase order (alone), work order (alone), order

**Order Value**:
The Client Order's value excluding GST, shown only to Team Members with the Project menu's Financial flag.
_Avoid_: contract value, budget (that is the Company's own figure)

**Teams**:
Who works on a Project: its Employees, Contractors, Suppliers and Vendors. Each party keeps its Projects in its own record; an Employee who signs in sees the Projects they are on (the Owner sees every Project). A Project's Teams page shows and changes all four, each in its own tab. Its Employees have a tab for every Role the Company has under the Project and Execution Department, between **All** and **Other** (those on any other Role) (ADR CM-0067). Each row opens that person's or party's page for a viewer who may read it (ADR CM-0044). Assigned on Add Project's second step, or any time after (ADR CM-0013 §6, CM-0038). The Team Members section went with Office Staff (ADR CM-0062). Called Resources until ADR CM-0042; code and the API still say Resources.
_Avoid_: Resources (on a site that means manpower, material and machinery), members (for all four), assignment

**Activity**:
A read-only feed, newest first, of what happened: on an Employee's page (Projects joined, left and moved between, attendance, each Check In and Check Out, marked inactive), on a Vendor's page (Projects they were added to and removed from, and each Check In and Check Out; ADR CM-0044 §7), and as a Project module: what the Feed has about that one Project (Employees added and removed, everyone's Check In and Check Out, and every change to the Project's records the viewer may view, with Comments; ADR CM-0082). Each entry sits on the day it applies to, not the day it was typed, and says who recorded it and when (ADR CM-0038). A check-in entry shows its photo, where it was taken and Open in Maps, only to viewers with Attendance Read on its Project; a voided one stays, struck through (ADR CM-0044).
_Avoid_: history (that is the transfer history), log, timeline, audit trail (for the screen)

**Feed**:
The first item in the main menu: what happened in the Company, newest first, each entry starting with who did it ("Priya Raman approved Purchase Order PO-0142"), without amounts. A Member sees the Activity of the Projects they are on and changes to what their Role lets them view; signing in and passwords need View on **Team Members**. The Owner sees everything. Filtered by Type, Project and dates. Needs **Feed** View and **Project** View in the Permission Matrix (ADR CM-0080, CM-0082).
_Avoid_: notifications (those are sent to one person), news, wall, audit log (for the screen)

**Comment**:
What a Team Member writes under an entry of the Feed or of a Project's Activity, as one thread on both. Whoever sees the entry may read and write; its writer or the Owner may delete it (ADR CM-0082 §6).
_Avoid_: remark (that is on the record itself), reply, note, post

**Custom Field**:
A field a Team Member names on one Project ("Site engineer", "Architect") and fills with text. Names already used on other Projects are offered so spelling stays the same.
_Avoid_: extra field, attribute, metadata

**Project Document**:
A file kept on a Project, filed under the paper it is a copy of (Tender, Quotation, LOA, PO / WO, Agreement) or Other. Any type but programs, up to 25 MB.
_Avoid_: attachment (for these), upload

**Album**:
A folder of Drawings on a Project. Every Project starts with Architect, Electrical, Plumbing and Structural Drawing; more can be added. An Album with Drawings cannot be deleted.
_Avoid_: folder, category (in UI copy)

**Drawing**:
One drawing sheet in an Album ("GF Plan", "Column layout"), kept as a series of Revisions; the latest is shown. PDFs and images open in the viewer; DWG and DXF files download.
_Avoid_: plan (for the record), blueprint, file

**Revision**:
One uploaded file of a Drawing, numbered R1, R2 … in the order they were uploaded. "Upload new revision" adds the next; older ones stay in the history.
_Avoid_: version, rev (in UI copy)

**Testing Item**:
A material tested on a Project (Rcc cube, Steel, Cement, Bricks to start with); on screens "Testing material". It holds Testing Reports and cannot be deleted while it has any.
_Avoid_: test type, material (alone)

**Testing Report**:
A lab report for a Testing Item: a name, the report date (under the Back-dated Entry policy for Material Testing Report), an optional remark and one PDF or image.
_Avoid_: test certificate, lab result

**Gallery**:
Every image and PDF kept on a Project — Documents, Drawing Revisions and Testing Reports in M4, site photos from later modules — in one read-only grid. Files are added and removed where they belong, never in the Gallery.
_Avoid_: media, photos (for the whole), album (that is for Drawings)

**Project sidebar**:
The sidebar while a Project is open: Back to projects, the Project's name, then the modules the Team Member may open under fixed headings (Overview, Setup, Site work, Materials & money, Quality, Sales, Files, Reports). Modules with tabs fold out into a submenu. Hide / show modules removes modules from it. Opening a Project lands on its first module, Dashboard for most; there is no Project home page (ADR CM-0020 §5).
_Avoid_: tabs, section bar

**Project Dashboard**:
A Project's figures over a chosen period (last 12 months by default): key figures, the Project summary, attendance, and the sections later milestones fill. Each Team Member chooses which sections they see and in what order (Manage dashboard).
_Avoid_: analytics, reports (those are files), Project home (there is none)

**Company Dashboard**:
Not in the product for now: it was removed until it is built again (ADR CM-0021 §4). Across the Projects a Team Member can see, the approvals waiting for them, open Issues & Snags, pending inspections, Employees present today and amounts due, with one row per Project leading to its Project Dashboard.
_Avoid_: home, overview, analytics

**Hidden module**:
A module someone with the Project's Update permission took off a Project's sidebar menu for everyone on it. Hiding changes the menu (and the Dashboard's sections), not what anyone may open.
_Avoid_: disabled module, removed module

**Pin**:
A Team Member's mark on a Project they want at the top of their Projects home. Each Team Member pins for themselves.
_Avoid_: favourite, star, bookmark

**Location**:
A named place on a Project where work happens: "Block A", "Chainage 0+000 – 2+500", "Culvert C3", with its address, its GPS coordinates (its **pin** on the map; ADR CM-0074) and an optional description, in the Team Member's order. One from before addresses has no pin until someone tags it. Every Project has Locations; Wings (Phases, Floors and Units), Amenities and Common Developments were removed by ADR CM-0061. Not an office location.
_Avoid_: site, area, zone

**Location Type**:
The kind of place a site entry happened at. Since ADR CM-0061 the only one is Location; any other is refused as unknown.
_Avoid_: location kind, place type

**LocationRef**:
The code name of a site entry's location: a Location of the entry's Project, checked against it. On screens it is shown as one line ("Location · Culvert C3"). Entries that pointed at a Wing or Amenity lost their location (ADR CM-0061 §4).
_Avoid_: address, position (in UI copy)

**Workspace (area)**:
The cross-project area of the app: Central Store, Central Inventory, Central Payment, Party Balance, Central Reports. A main-menu area. HRMS was here until ADR CM-0034. Not the tenant — that is the Company.

**Human Resources (area)**:
The main-menu area for everyone the Company employs (ADR CM-0034), in two groups: Staff (Employees, Vendor, Grades, Role Management; ADR CM-0036, CM-0055, CM-0062) and Attendance, leave and salary (for Employees who sign in; called HRMS until ADR CM-0072). Written out in the menu, never shortened. It opens on Employees.
_Avoid_: HR, People, Team (for the area)

### Marketing

**Marketing (area)**:
The main-menu area, after Projects, for winning new work from companies (ADR CM-0040): Dashboard, Visits, Follow-ups, Companies, Team and Reports. Company-level, never inside a Project. Shown only to members whose Role opens one of its entries. Not the Sales CRM, which follows a Project's Inquiries.
_Avoid_: Lead, Inquiry (Sales CRM words), CRM, sales (for the area)

**Prospect Company**:
A company the marketing team visits to win work. It becomes a Client only when a Project is created for it, and stays in Marketing after that.
_Avoid_: lead, prospect, customer, account

**Contact**:
A person at a Prospect Company. Once any exist, exactly one is the primary Contact.
_Avoid_: lead, point of contact (that is the Contact a Visit names)

**Visit**:
One planned or completed visit to a Prospect Company by one or more Marketing People, numbered MV-0001…. Missed is a planned Visit whose time passed, worked out, never stored.
_Avoid_: meeting, call, appointment

**Follow-up**:
Something owed after a Visit (a call, a return Visit, an email, a quotation to send), with an owner and a due date.
_Avoid_: task, reminder

**Stage**:
Where a Prospect Company stands: New, Contacted, Requirement received, Quotation sent, Negotiation, Won, Lost. Fixed in code. Not the Sales CRM's Funnel Stage.
_Avoid_: status, funnel stage

**Lost Reason** (Marketing):
Why a Prospect Company moved to Lost: Price, Went to a competitor, No requirement now, Not reachable, or Other with words. Fixed in code; cleared when the company leaves Lost. Not the Sales CRM's per-Project Lost Reasons.
_Avoid_: loss reason, close reason

**Assigned to**:
The Marketing Person chasing a Prospect Company; the person who added it unless they pick another. Only Reassign moves it.
_Avoid_: owner (a Follow-up has an owner), account manager

**Marketing Person**:
A Team Member whose Role adds Visits, or the Owner: an Employee who signs in on the **Marketing** Role, the default Role for them; not a record of their own. Added with Add Employee (ADR CM-0062).
_Avoid_: salesman, executive, marketing staff

### Documents

**Daily Worksheet**:
The day's work record per Contractor and location, optionally with a Work Type: labour counts, approximate work done, materials consumed, photos.
_Avoid_: DPR (that is the Daily Progress Report built from Worksheets), daily log

**PR / PO / GRN / MT / MR / DN**:
Purchase Request, Purchase Order, Goods Receipt Note, Material Transfer, Material Request (central store), Delivery Note. Spell them out on first use in a screen. This Purchase Order goes from the Company to a Supplier; the one a Client sends the Company is the Client Order.
_Avoid_: requisition, indent, invoice (for a PO)

**Petty Cash**:
A per-custodian cash float with payment, receipt and transfer vouchers that need approval.
_Avoid_: imprest, cash box

**Transaction**:
An entry on a Company bank or cash account: Payment In or Payment Out.
_Avoid_: payment (alone), entry

**Inquiry**:
A pre-sales lead on a Project with a funnel stage, closed as Converted or Lost. Interested In is a unit type in words. Bookings (the unit-level sale record) and sales Units were removed by ADR CM-0061.
_Avoid_: enquiry, lead (in UI copy), sale, booking

### Settings and rules

**Sequence ID**:
The document number format per module, e.g. `PR/26-27/P1/00001`. Counters restart each fiscal year (April–March).
_Avoid_: serial number, invoice number

**Back-dated Entry**:
An entry dated in the past. How many days back a Team Member may create or edit one is set per module, can be overridden by Role (ADR CM-0033), and stops at the Financial Closing Date.
_Avoid_: backdate, past entry

**Plan / Subscription**:
What the Company has bought (projects, Team Members, HRMS seats, storage) and until when. A new Company has no plan, and nothing is limited, until its Owner buys one.
_Avoid_: license, package

### Employee attendance and wages

**Attendance**:
Employee attendance is one status per Employee per day (Present, Half Day, Absent, On Leave, Holiday) in the Project they were on that day, or under **No Project** when they were on none (ADR CM-0057). It is marked on a Project's Attendance, or for everyone on Human Resources → Attendance → **All Employees**: its **List** shows who came when and takes one Employee's attendance with a photo or by hand, and **Mark many** marks many in one save (ADR CM-0058). Vendor attendance is a headcount per shift and Labour Category (Full day, Half day, OT hours).
_Avoid_: muster (for the daily entry)

**Check-In** (a Project's):
The screen under a Project's Attendance where the member holding the phone or tablet checks in an Employee or a Vendor of that Project: a photo from the camera, the server's time and the location (ADR CM-0043). Each **Check In** or **Check Out** is one **check-in entry** in the Project's **Check-In log**; a person may have several a day. An Employee's entries write their day's In, Out and break, and the first one marks them Present, whatever their Role (ADR CM-0055). A Vendor's entries are a log only. An Employee on no Project is checked in the same way from All Employees, under **No Project** (ADR CM-0058). Not HRMS check-in, which a member does for themselves on their own phone.
_Avoid_: punch, kiosk, Attendance Mode, face attendance (nothing compares faces)

**Your check-in**:
The bar at the top of every page with the signed-in Employee's own Check In or Check Out (ADR CM-0076). It records a check-in entry like a Project's Check-In does, for themselves only, and needs no permission. It is not HRMS attendance.
_Avoid_: banner, attendance reminder

**Void** (a check-in entry):
Striking out a wrong check-in entry with a reason. Entries are never edited or deleted; an Employee's day is worked out again from the entries left.
_Avoid_: delete, cancel (for an entry)

**Paid Leave**:
An On Leave day that is paid. The only way a daily-wage Employee is paid for a day off.

**Overtime (OT)**:
Hours beyond the day, at a rate per hour; at most 24 hours a day for an Employee.

**Transfer**:
Moving an Employee to another Project from a date. Their balance goes with them.
_Avoid_: shift (for this), reassign

**From / Last day**:
An Employee's first and last working day on a Project, asked when they are added to it or removed from it on the Project's Teams. The history is dated the first day on (From) and the first day off (the day after the Last day) (ADR CM-0038).
_Avoid_: end date, relieving date

**Ledger / Balance**:
Every amount owed or paid is an entry that is never edited; a balance is the sum of entries (ADR CM-0004). Positive is owed to the Employee or Vendor; an Advance makes it smaller.
_Avoid_: account (for an Employee's balance)

**Opening Balance**:
What was owed (or advanced, if negative) on the joining date, before the app.

**Wage Payment / Advance**:
Money paid against wages earned (Payment) or ahead of them (Advance), by Cash or Bank.
_Avoid_: salary (that is HRMS), settlement

**Previous Balance / To Pay / Final Amount**:
For a period: owed before it, earned in it (wages + OT), and owed at its end after Advances and Payments.

**Muster Roll**:
The monthly combined attendance and wage register for the Company's own Employees, printed for labour-law inspection.
_Avoid_: attendance sheet

### HRMS (staff attendance, leave and salary)

**HRMS**:
The **Attendance, leave and salary** group of the Human Resources area, which is what screens call it (ADR CM-0072); HRMS stays in code, addresses and these docs, for the Company's own salaried staff: check-in attendance, shifts, holidays, leave and monthly salary ([`modules/10`](./docs/modules/10-hrms.md)). Separate from Employee attendance and wages; the two registers never mix, though All Employees, the page that marks every Employee's day, is in its Attendance tabs (ADR CM-0057). Spelt in capitals.
_Avoid_: HR (that is the Human Resources area, written out), payroll (for the whole module), Hrms

**Employee Salary Set-up** (HRMS; "Employee Management" before ADR CM-0072):
The page of each Team Member's salary set-up: a monthly salary, attendance on their own phone (ADR CM-0012 §18). It is about Team Members, not the **Employee** record (ADR CM-0055); say Team Member or member there.
_Avoid_: Employees (for this page)

**HRMS Team Member**:
A Team Member whose Member Type is HRMS: attendance, leave and salary only, no Projects. Counts against the plan's HRMS seats; the Projects home sends them to Human Resources. The Sign-in card calls the type **Human Resources only**.
_Avoid_: HRMS user, HRMS employee

**Branch**:
An office the Company's people check in at: a name and a fence (a point and a radius of 25–5,000 m). Members can be linked to Branches; a member linked to none may check in at any Branch.
_Avoid_: office (for the record), location, geofence (alone)

**Site fence**:
The check-in fence on a Project's site, one per Project, for the Team Members assigned to that Project. Branches and Site fences are listed together on Branches & Sites.
_Avoid_: project branch, site branch, geofence (alone)

**GPS requirement**:
How HRMS Settings treats the location at check-in: **Disabled** (no location needed), **Record only** (captured if the phone gives one; Outside fence goes to approvals) or **Required** (Outside fence is refused).
_Avoid_: GPS mode, location policy

**Check in / Check out**:
Starting and ending one attendance entry on the member's own phone. A day may have several entries; at most one is open. Buttons say "Check In" and "Check Out"; the nouns are check-in and check-out.
_Avoid_: punch in / out, clock in / out, log in / out, mark attendance

**Missed checkout**:
A check-out added later, with a reason, to an entry left open on an earlier day. It waits in Attendance Approvals.
_Avoid_: forgotten checkout, regularisation

**Back-dated attendance**:
A whole past day (check-in and check-out times) added later with a reason; on screens "Add Back-dated Attendance". It passes the Back-dated Entry check and waits in Attendance Approvals.
_Avoid_: manual attendance, regularisation, backdate

**Outside fence**:
A check-in farther from every fence that applies to the member than its radius (plus the phone's accuracy, at most 50 m). Refused when GPS is Required; accepted and sent for approval when it is Record only.
_Avoid_: out of range, geofence violation

**Day status**:
What one member's day counts as: **Present**, **Half Day**, **Absent**, **On Leave**, **Holiday** or **Week Off** (grid letters P, HD, A, L, H, WO). Holiday wins over Week Off, which wins over On Leave, which wins over hours worked. **Late** is a flag beside the status, never a status. Not the Labour Attendance statuses, though the words match.
_Avoid_: leave (for On Leave), off, weekend, holiday (for a Week Off)

**Shift**:
A template of the working day: start and end, working hours, half-day hours, grace period and whether overtime is paid. A member with no Shift works the HRMS Settings day, shown as "Standard". Shift Management assigns Shifts and Rotations from a date until changed.
_Avoid_: timing, schedule (for the template); shift (for a Transfer)

**Rotation**:
A repeating cycle of Shifts and Week Offs: Week (7 slots from Monday), Month (31 slots from day 1) or Custom Cycle (2–12 slots from the assignment's start).
_Avoid_: roster, rota, shift pattern

**Leave type**:
A kind of leave: Casual, Sick, Privilege, Maternity, Compensatory Off, Loss of Pay (seeded) or the Company's own. Paid or unpaid, a yearly limit, how it is credited, carry forward and whether it needs approval.
_Avoid_: leave category, leave code

**Leave structure**:
A named bundle of Leave types with each one's yearly entitlement, assigned to members from a date. A member with none gets every active Leave type at its yearly limit.
_Avoid_: leave policy, leave plan, leave template

**Leave balance**:
What a member has left of one Leave type in a leave year (calendar year, or financial year labelled "26-27"). It is the sum of ledger entries (initial, accrual, carry forward, adjustment, reserved, released, used, restored), never a stored number (ADR CM-0004); pending requests count as taken.
_Avoid_: leave quota, leaves left, leave count

**Accrual**:
Leave credited month by month on the accrual day, up to the entitlement, when "Credit leave every month" is on in HRMS Settings. Upfront types (Casual) are credited in full when the balance is initialised instead.
_Avoid_: leave credit run, earned leave (for the process)

**Carry forward**:
Unused days of a Leave type brought into the next leave year, capped by the type's maximum and the Company's, posted once.
_Avoid_: rollover, encashment (not built)

**Leave request**:
An application for leave days, each Full, Morning or Afternoon. States: **Pending**, **Approved**, **Rejected**, **Withdrawn** (taken back while pending), **Cancellation requested** (approved, cancellation asked for) and **Cancelled**.
_Avoid_: leave application (in UI copy), leave ticket, revoked

**Salary structure**:
A template of how a monthly salary is made up: Components, PF, ESI, PT, other deductions, and whether absent days and unpaid leave are deducted. Members get one in Employees with their base salary.
_Avoid_: CTC template, pay grade, salary template

**Component**:
One earnings line of a Salary structure (Basic, HRA, Special Allowance…): a fixed monthly amount or a percentage of the member's base salary, marked when it counts for PF wage.
_Avoid_: head, pay head, allowance (for every line)

**Balancing component**:
The one Component that takes the base salary less the others, so the Components always add up to the base. A member's override never changes it.
_Avoid_: residual, plug, remainder

**Salary run**:
Working out a month's Salary slips for every Configured Team Member, from attendance and leave: by hand (Calculate Salary on Team Salary) or automatically on the salary day. Running it again replaces Calculated slips and keeps Approved and Paid ones.
_Avoid_: payroll, payroll run, process salary

**Salary slip**:
One member's month in figures: day counts, earnings, deductions, employer contributions and net payable. **Calculated** → **Approved** → **Paid**. A Salary advance has a slip of its own.
_Avoid_: pay record, salary entry, payslip (for the record)

**Payslip**:
The PDF of an Approved or Paid Salary slip, stored once and never changed. Members download their own from My Salary.
_Avoid_: salary slip (for the PDF), pay stub, salary certificate

**Salary advance**:
Salary paid ahead of the month ("Pay Advance"), with a number of instalments; later Salary slips recover it automatically and show "Advance recovered". Not the Advance on an Employee's ledger.
_Avoid_: loan, salary loan

**Month lock**:
Approving a member's Salary slip closes their month: attendance entries, leave requests and leave decisions dated in it are refused (`MONTH_LOCKED`), and corrections wait for the next month.
_Avoid_: freeze, period close, payroll lock

**PF / EPF / EPS / EDLI**:
Provident Fund: 12% of the PF wage from the member and 12% from the Company. The Company's 12% splits into EPS (Employees' Pension Scheme: 8.33% of the PF wage up to ₹15,000) and EPF (Employees' Provident Fund, A/c 1: the rest). EDLI (Employees' Deposit Linked Insurance) is reported on the EPF wage up to ₹15,000. Rates and ceilings are dated tables (ADR CM-0008).
_Avoid_: provident fund (after the first use), pension (for EPS)

**ESI**:
Employees' State Insurance: 0.75% of gross earnings from the member and 3.25% from the Company, for a member whose gross was within ₹21,000 at the start of the contribution period (April–September, October–March). The member's ESI number is the **IP number** (Insured Person).
_Avoid_: ESIC (that is the Corporation), medical insurance, mediclaim

**PT**:
Professional Tax: a monthly state tax by salary slab for the PT state in HRMS Settings (some states differ for women), or a flat amount set on the Salary structure.
_Avoid_: profession tax, P.Tax

**UAN**:
Universal Account Number: the member's 12-digit PF number, entered in Employees.
_Avoid_: PF number, PF account number

**ECR**:
Electronic Challan cum Return: the EPFO's monthly PF upload, exported with the ESI contribution file from an approved month on Team Salary (Export → PF ECR). Members without a UAN, or without an IP number for ESI, are listed in the Excel instead of the upload.
_Avoid_: PF challan (that is the payment), PF return file

### Money

**Amount**:
Money is integer paise in code and `₹1,00,000.00` (Indian grouping) on screen.
_Avoid_: price (unless it is a rate), cost

## Say / do not say

| Say                   | Do not say (in UI copy)         |
| --------------------- | ------------------------------- |
| Company               | organization, tenant, org, firm |
| Employee              | staff, Office Staff             |
| Team Member (sign-in) | user, staff                     |
| Owner                 | admin, super admin              |
| Permission Matrix     | roles, ACL                      |
| Employee              | labour, worker, labourer        |
| Vendor (labour gang)  | supplier, contractor            |
| Supplier (material)   | vendor                          |
| Project               | site, job                       |
| Daily Worksheet       | daily log                       |
| Inquiry               | enquiry, lead                   |
| Sequence ID           | serial number                   |
| Back-dated Entry      | backdate                        |
| Sign in / Sign up     | log in, register                |
| Employees (plural)    | labours, labourers, workers     |
| Rate Card             | price list                      |
| Wage Payment          | salary (for Employees)          |
| Client                | customer                        |
| Album (Drawings)      | folder                          |
| Revision (R1, R2 …)   | version                         |
| Testing material      | test type                       |
| Gallery               | media                           |
| PO / WO (Client)      | purchase order (alone)          |
| Tender / RFQ ref.     | enquiry ref.                    |
| HRMS                  | HR, payroll (for the area)      |
| Check In / Check Out  | punch in, clock in, log in      |
| Back-dated Attendance | regularisation, manual entry    |
| Rotation              | roster, rota                    |
| Leave structure       | leave policy                    |
| Leave balance         | leave quota                     |
| Salary run            | payroll                         |
| Payslip               | pay stub, salary certificate    |
| Salary advance        | loan                            |
| Month lock            | freeze, period close            |
| IP number (ESI)       | ESIC number                     |

`Workspace` appears in code because `@repo/auth` calls a Company a Workspace. It never appears in UI copy as the tenant; on screens "Workspace" names only the cross-project area.
