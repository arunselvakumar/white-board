# AGENTS.md

Instructions for anyone (human or agent) changing this repository.

## What we are building

**Whiteboard** is an education-management product. The authenticated app is Whiteboard. The public site is the **Marketing Site**. They are not one app.

We sell first to **Training Institutes** (computer education centres, home tuition, skill/vocational shops). **Preschool** can also be chosen at Workspace Creation; it is a second bounded context (`src/preschool`, ADR-0055, [`docs/prd/preschool-p0.md`](./docs/prd/preschool-p0.md)) with its own words (Child, Centre, Programme, Classroom, Admission). School, College, University, and Other exist as **Coming soon** and cannot be selected.

Current slice is **P0 — Replace the register**: an Owner can add a **Student**, put them on a **Course**/**Batch** with **Timings** and **Class Mode**, take a **Fee Payment**, issue a **Receipt**, and see today’s Batches on the **Owner Dashboard**.

- Product language: [`CONTEXT.md`](./CONTEXT.md) — use those words; do not invent synonyms
- P0 spec: [`docs/prd/training-institute-p0.md`](./docs/prd/training-institute-p0.md)
- Ticket board: [`docs/prd/tasks.md`](./docs/prd/tasks.md) — work in sequence, update Status
- Architecture: [`docs/adr/`](./docs/adr/) — follow every ADR that applies; do not quietly reverse one

P1 (attendance, enquiry CRM, session calendar, certificates, WhatsApp) and School/College modules are out of scope until P0 tickets are `done`.

## How to pick work

1. Open `docs/prd/tasks.md`.
2. Take the next `todo` whose `Blocked by` tickets are `done`.
3. Set it to `in_progress`, implement, verify, set `done`.
4. Do not skip ahead to Fees or Dashboard while Course/Student/Batch/Enrollment are open.

## Language (non-negotiable)

| Say                              | Do not say                                    |
| -------------------------------- | --------------------------------------------- |
| Workspace                        | organization, tenant, org (in UI copy)        |
| User                             | account, customer                             |
| Student                          | user, pupil (Student is not a User)           |
| Course                           | class (as the catalog entity)                 |
| Batch                            | section, period                               |
| Enrollment                       | admission (admission is creating the Student) |
| Class Mode                       | delivery type                                 |
| Fee Plan / Fee Payment / Receipt | invoice, bill (in P0)                         |
| Owner Dashboard                  | analytics                                     |

A **Student** remains a Workspace record, distinct from a User. Add Student invites a Student with an email address as `student` and father, mother, and Guardians with email addresses as `parent`. Roles are `owner`, `teacher`, `student`, and `parent` (ADR-0034). The Owner alone can use the register screens and APIs; Teachers, Students, and Parents have their own screens.

## Architecture

- Context-first modular monolith inside Whiteboard: `apps/whiteboard/src/<context>/{domain,application,infrastructure}` (ADR-0009). How-to: [`.grok/skills/modular-monolith/SKILL.md`](./.grok/skills/modular-monolith/SKILL.md).
- First product context is **`training-institute`**.
- Each bounded context gets its own Postgres schema (`training_institute`), its own Prisma schema file with context-prefixed models and enums (`TrainingInstituteStudent`), its own API prefix (`/api/training-institute/...`), and context-prefixed HTTP models and OpenAPI components (ADR-0030). Inside the context folder, names stay unprefixed. A context never imports another context's folder (ESLint enforces it); refer to other contexts by ID.
- HTTP is Next.js Route Handlers in `apps/whiteboard/app/api` (ADR-0006). No separate API process.
- Writes = commands, reads = queries, no bus (ADR-0007). Named operations, not generic PATCH (ADR-0015).
- Zod only on HTTP Request/Response models next to routes (ADR-0016, ADR-0021). Domain does not import Zod.
- OpenAPI from those models; a route is unfinished until it is on `/api/docs` (ADR-0012).
- Tenant is the **Active Workspace** on the Session. Never send `workspaceId` in the body (ADR-0014). 401 no Session, 403 no Active Workspace, 404 other tenant.
- Identity (Users, Sessions, Workspaces, members, invitations) lives in the `identity` schema, owned by `packages/auth` (`@repo/auth`, Better Auth; ADR-0034). Other contexts hold User and Workspace ids as opaque strings and never join to `identity`. Only `@repo/auth` imports `better-auth` (ESLint enforces it). Auth emails are React Email templates in `packages/email-templates`.
- Soft delete is an invisible tombstone (ADR-0019). Lists use bidirectional cursors plus total (ADR-0020).
- Errors: `{ code, message, details? }` (ADR-0017).
- Construction Management: every command that changes something writes an audit event with words for it, so it shows in the Feed and on the Project's Activity (ADR CM-0082). How-to: [`.grok/skills/activity-feed/SKILL.md`](./.grok/skills/activity-feed/SKILL.md).
- Prisma lives only in the product's database package: `packages/db/whiteboard` (`@repo/whiteboard-db`) for Whiteboard, `packages/db/construction` (`@repo/construction-db`) for Construction Management (ADR-0010, ADR-0040). An app never imports the other product's package. Migrations that move tables are written by hand; never accept a generated drop-and-recreate (ADR-0030).

## Logging

`@repo/logging` writes one canonical log line per request, queue job and browser error (ADR-0057). A new route or page gets its line without any code. Never use `console` in an app; ESLint refuses it.

- **Caught an error and carried on?** `logError("Fixed text", error, { someId })`, or `logWarning` when it is expected now and then. An empty `catch` needs one, unless the error is the answer (a parse that may fail).
- **Answering 5xx from a caught error?** `logFailure(error)`. `mapError` already does it.
- **Worth knowing about a request?** `currentLogLine()?.set("rowCount", n)` or `.setId("webhookEvent", event)`. Ids, counts, codes and flags only: never a name, email, mobile, address, amount of pay or anything else a person typed.
- **Calling an outside service?** `trackCall("razorpay", () => fetch(…))`.
- **Work after the response or in a job?** `withLogLine("StorePayslips", async (line) => …)`.
- **In the browser:** queries, mutations, `apiJson` and error boundaries already report. A new class error boundary calls `reportClientError` in `componentDidCatch`; a `fetch` outside `apiJson` uses `reportingFetch`; both come from `@repo/logging/browser`.

## UI

- Import from `@repo/ui`. No native `<select>`, `<input>`, `<textarea>`, or raw `<button>` for product chrome.
- Forms: react-hook-form + zod. Select via `Controller`.
- Visual tokens: ADR-0002, ADR-0003.
- In-app chrome: `AppShell` with nav from `lib/app-nav.ts` (Training Institute) or `lib/preschool-nav.ts` (Preschool), picked by the Workspace's Institution Type. Page reads: `useSuspenseQuery` + `queryOptions` in `src/queries` (ADR-0026).
- Patterns: [`.grok/skills/frontend-patterns/SKILL.md`](./.grok/skills/frontend-patterns/SKILL.md), [`.grok/skills/tanstack-query/SKILL.md`](./.grok/skills/tanstack-query/SKILL.md).
- Student photos and initials use `app/(app)/_components/students/student-avatar.tsx`; see [`docs/ui/student-avatar.md`](./docs/ui/student-avatar.md) for the color rule. Do not choose avatar colors in individual screens.
- Add and edit forms use the Add Student page content width: `w-full p-6` outside and `w-full max-w-4xl` inside. Keep Add Course, Edit Course, Add Batch, and Edit Batch at the same width; apply it to Enroll Student and future add flows too. Use responsive field layouts so the forms make use of that width.

## Where components go

Both apps (Whiteboard and Construction Management) place a component by the pages that use it:

- **Used by one page:** in `_components/` next to that `page.tsx`. Next.js treats a `_`-prefixed folder as private, so it never becomes a route.
- **Shared by pages in one subtree:** in `_components/` in the nearest folder that holds every page that imports it (for example `app/(app)/students/_components/` for a form used by Add Student and Edit Student). Where that folder collects pieces from several areas (`app/(app)/_components/`, `app/app/_components/`), keep one subfolder per area.
- **App-wide:** in `components/`. That is `ui`, `forms`, `money`, `query-provider`, `query-suspense`, `page-transition`, `theme-preference-sync`, and pieces used across route groups (sign-in and onboarding alike).
- Tests, fixtures and `*-skeletons.tsx` sit beside the component they cover.
- Move files with `git mv`, in a commit that only renames, so `git log --follow` and blame survive.

## Comments

Write a comment only when the code cannot say it:

- **Write:** invariants, units and ranges (`/** 1–12; the academic year starts on the 1st of this month. */`); a non-obvious reason the code is the way it is; a pointer to an ADR where the code deviates from the obvious (`(ADR-0047)`, `(ADR CM-0011)`).
- **Do not write:** ticket or milestone IDs (`CM-501`, `P0-002`, `M10`) or menu paths (`Masters → …`) — those belong in the PR and commit message; comments that restate the name of a function, prop or type; history ("used to…", "now…", "for now") instead of what the code does.
- `bun run check-comments` (in CI) fails on a ticket ID inside a comment under an app's `app/` or `components/`.

## Testing

- Domain unit tests (no Prisma) for invariants.
- HTTP tests against real Postgres (`whiteboard_test`), not SQLite (ADR-0023).
- `bun run test` and `bun run test:http`. Typecheck: `bun run check-types`.
- TypeScript is split: `tsc` and `next build` use 7, ESLint uses 6 until typescript-eslint supports 7.1 (ADR-0045, README “TypeScript”). Do not change `typescript` versions on their own.
- Verify UI in the running app in a browser, and for Construction Management in its Playwright end-to-end tests (ADR CM-0031). The repo has no Storybook (ADR-0056). A screenshot is not verification.

## Commands

```sh
bun install
docker compose up -d
bun run generate
bun run --filter @repo/whiteboard-db migrate:deploy
bun run dev --filter=whiteboard   # :3001 (Marketing Site: --filter=marketing, :3000)
bun run test
bun run test:http
bun run check-types
```

Whiteboard APIs: http://localhost:3001/api/docs (the Marketing Site runs on http://localhost:3000)

## Do not

- Build School/College features (report cards, TC, transport, library, hostel, periods).
- Treat Students as Users.
- Hang fees off the Student instead of the Enrollment.
- Add attendance, WhatsApp, GST, live video, or franchise royalty in P0.
- Add a sample Todo context back.
- Add a second process, a CQRS bus, or a Workspace table in Prisma.
