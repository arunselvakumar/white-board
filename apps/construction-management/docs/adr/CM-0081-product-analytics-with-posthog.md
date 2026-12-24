# CM-0081 — Product analytics with PostHog: named events only, no personal details

- Status: accepted (2026-12-24, the owner asked for it); built, and switched off until the keys are set (see Turning it on)
- Date: 2026-12-24
- Relates to: [ADR-0057](../../../../docs/adr/0057-canonical-log-lines.md) (canonical log lines, and what may be in them), [CM-0021](CM-0021-reporting-notifications-backups-product-decisions.md) §8 and §10 (Download My Data, account and Company deletion), [CM-0029](CM-0029-sign-in-as-a-customer.md) (sign in as a customer), [CM-0043](CM-0043-site-check-in.md) (photos and locations are personal data), [CM-0080](CM-0080-feed.md) (the audit trail)

## Context

Nothing tells us how Construction Management is used. The logs (ADR-0057) say whether a request worked, and the Feed tells an Owner what happened in their own Company. Neither answers:

1. Do new Companies get set up?
2. Which modules are used?
3. Do Companies keep coming back?
4. What comes before a Company pays?

The owner has a PostHog organization, Construction Management, with an empty project on PostHog's US cloud.

The app holds wages, bank details, Aadhaar and PAN numbers, photos of workers and their locations. PostHog's defaults do not suit that: its autocapture [records the text of what people click](https://posthog.com/docs/product-analytics/autocapture), which here is names and amounts.

## Decision

### 1. We send named events and page views, and nothing PostHog collects by itself

Autocapture, session replay, heatmaps, surveys and PostHog's error tracking are off, in the code and in the project's settings. Errors stay with ADR-0057. We set every one of these options ourselves and do not rely on the SDK's defaults, which change between versions.

Only production sends anything. Development, tests and previews have no key.

Three settings turn it on: `POSTHOG_PROJECT_TOKEN`, `POSTHOG_PROJECT_ID` and `POSTHOG_PERSONAL_API_KEY`. The first sends, the other two delete. Nothing is sent unless all three are set, so we never collect what we could not delete. To stop, unset the token alone and deploy: deletions still run, and pages already open stop too (§4).

### 2. The events

| Area                | Events                                                                                                                                            |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Getting started     | `user_signed_up`, `company_created`, `project_created`, `employee_added`, `join_request_accepted`                                                 |
| Site work           | `attendance_marked`, `check_in_recorded`, `worksheet_created`, `progress_report_generated`, `task_created`, `issue_created`, `inspection_created` |
| Materials and money | `purchase_request_created`, `purchase_order_created`, `goods_receipt_created`, `party_payment_recorded`, `wage_payment_recorded`                  |
| Approvals           | `approval_decided`, with `document` (`purchase_order`, `leave_request`, …), `decision` (`approved` or `rejected`) and `bulk`                      |
| People and reports  | `salary_approved`, `visit_created`, `visit_completed`, `report_generated` (with the report's `kind`)                                              |
| Billing             | `checkout_started`, `subscription_paid`, `plan_limit_hit` (with `reason`: `limit` for `PLAN_LIMIT_EXCEEDED`, `expired` for `PLAN_EXPIRED`)        |
| Pages               | PostHog's `$pageview`, for pages under `/app`                                                                                                     |

Names are `record_verb` in the past tense, in the words of `CONTEXT.md`. A new event is added to this list with the question it answers. Updates and deletes are left out: they answer none of the four.

Every event has the User's id, the Company's id, the `@repo/auth` role (`owner` or `member`) and the release. `user_signed_up` is the exception: it has no Company and no role, because a new User has neither yet. Page views also have the route pattern and the Company's plan, the month it was created, and its size in bands (Employees: 1–10, 11–50, 51–200, over 200; Projects: 1, 2–5, 6–20, over 20; and 0 for a Company that has none yet). The names of the Company and of its Roles are not sent, because a Company types them itself.

### 3. Events come from the server, off the request's log line

A finished `HttpRequest` line already has the method, the route pattern, the status, `failureCode`, and the caller's User, Company and role. A second sink beside the console one looks up the method and route in a list, where each entry names its event and the status codes that count: 201 for a route that creates something, 200 or 204 for one that changes something. The line's own `outcome` is not used, because ADR-0057 calls a 4xx refusal `succeeded`.

`plan_limit_hit` is the one event for a refusal. A request refused with `PLAN_LIMIT_EXCEEDED` or `PLAN_EXPIRED` sends it, whatever its route, and nothing else.

So:

- most events need no code in a route;
- a request that was refused or failed is never counted, and neither is a repeat of one already saved (a check-in sent twice answers 200 the second time, not 201);
- an ad blocker does not hide them;
- a request with no User, such as a daily job, sends nothing.

What the line does not know is added to it where it is known:

- **`user_signed_up`**: every sign-in request shares one route.
- **`company_created`** and **`join_request_accepted`**: when the request starts, the caller is not yet in the Company it is about.
- **`report_generated`**: the report's kind is in the request body.
- **`approval_decided` for several Inspections at once**: those two routes skip the ones already decided, and answer 200 even when that is all of them. They put how many they decided on the line, and none means no event. Every other bulk decision is all or none, and a repeat answers 409.
- **`approval_decided` for Transactions and account transfers at once**: they share one route, which puts how many of each it decided on the line. `document` is `transaction` or `account_transfer`, as when one is decided by itself, and `mixed` for both.
- **`subscription_paid`**: a payment is confirmed by the browser, by Razorpay's webhook, or by both. It is raised once, when the order becomes paid, for the User who placed it. The webhook has no Session, so the order gets a flag, set at checkout, for one placed by White Board staff signed in as the customer. Such an order sends no event (§6), and neither does one whose User has since turned the switch off or deleted their account.

PostHog being slow or down never slows or fails a request. An event that cannot be sent is lost, not retried.

### 4. Page views come from the browser, only when signed in

The PostHog script loads inside `/app` and nowhere else. Public pages have no analytics and no analytics cookie, and the token in `/join/<token>` never reaches PostHog.

- The address sent is the page's own pattern, like `/app/projects/[id]/tasks`. It is found by matching the address against a list of the app's pages, type-checked against the one `next typegen` writes ([CM-0045](CM-0045-typed-page-links.md)). An address that matches no page is sent as `unknown`.
- `routeTemplate`, which the logs use, is not enough here. It guesses which parts of an address are ids, so a name typed in one's place (`/app/staff/employees/Alice`) stays as it is.
- The query, the page title and the referrer are dropped: search boxes put typed names in the address.
- `before_send` rebuilds each event from a list of allowed properties, so a property a new SDK version adds is not sent. Beside our own, it keeps the browser, the operating system, the type of device, and random ids for the visit and the tab.
- What the script remembers is in local storage, not a cookie. It is cleared on sign-out, when the User turns the switch off (§7), and before another User's first page view.
- Before each page view the browser asks our server whether it may still send one. An open page keeps the settings it was loaded with, and the User may since have turned the switch off on another device, or we may have stopped analytics. A no, or no answer, means no page view. It costs one small request for each page opened.
- The script asks PostHog for no settings, so nothing can be turned on from PostHog's side.
- The browser talks to PostHog directly. A proxy through our own address would get past ad blockers, but Next.js rewrites [forward cookies by default](https://posthog.com/docs/advanced/proxy/nextjs), and ours include the Session.

### 5. What is never sent

Names, emails, mobiles, addresses, amounts of any kind, wages, bank details, Aadhaar, PAN, GSTIN, photos, locations, file names, and anything else a person typed. An event's properties are ids, counts, flags and fixed words.

The project discards IP addresses and has GeoIP turned off. Both are needed: with the address discarded alone, [PostHog still adds the country and city](https://posthog.com/docs/privacy/data-collection).

A User's id leads back to a person through our own database, so what PostHog holds is still personal data and is treated as such.

### 6. Who is not tracked

- **Employees who do not sign in.** They are never the subject of an event, and an event about their attendance or pay does not say whose it was.
- **White Board staff signed in as a customer** (CM-0029). The line says `callerImpersonated`; it sends no event, and the script does not load. Otherwise our own support work would count as the customer's use.
- **Users who turned it off** (§7).

### 7. Notice and choice

My Profile → Privacy says what is collected and why, and has a **Share usage data** switch. It is on until the User turns it off. The choice belongs to the User, across all their Companies and devices, and covers the server's events as well as the browser's.

A Privacy Policy that names PostHog is published before the first event is sent. Today neither this app nor the Marketing Site has a Privacy Policy or Terms page.

### 8. Deletion

- **Delete My Account** also deletes the User's PostHog person and events.
- **Delete Company** also deletes the events with that Company's id, on the day the Company is purged. Its Users keep theirs from other Companies. PostHog deletes by anything but a person only through a data deletion request, which its own staff review first. We send the request and do not learn whether it was refused, so somebody has to look at the project's list of requests.

Both run from the queue an hour later, because PostHog deletes only the events it already has. PostHog being down does not hold up a deletion: a job that runs out of attempts logs an error and starts over the next day, until it works. It is the same row of the queue, changed in one write, so a crash in between cannot lose it. A project can have five open requests at a time, and the rest wait the same way. PostHog removes events [in batches, usually at a weekend](https://posthog.com/docs/privacy/data-storage), so they are gone some days after ours.

### 9. The project stays on the US cloud

Nothing sent names a person, and PostHog has no region in India. This is the one choice that is hard to undo: moving a project to the EU cloud later [needs a Scale or Enterprise plan and a PostHog engineer](https://posthog.com/docs/settings/projects). It can be changed freely until the first event is sent.

## Turning it on

The code is in place: the switch (§7), the server's events, page views and deletion. What is left, in this order:

1. Publish the Privacy Policy (§7).
2. Set the project's own settings (§1, §5).
3. Try it on a preview with a test project: does an event sent after the response arrive (open question 3), and does PostHog accept a data deletion request (§8)? PostHog calls that part of its API an alpha.
4. Set the three keys for Production only. The personal key needs `person:write` and `data_deletion:write`, and nothing else.
5. Make one dashboard for each of the four questions.

## Going back to an older release

Unset the token first (§1). A release from before this one still erases accounts and purges Companies, but does not queue the deletion of what PostHog holds. Deletions already queued are safe: that release leaves jobs it does not know in the queue, and they run once this code is back.

So when it is back, queue the ones that were missed. `account_deletions` and `company_deletions` keep a record of each. Replace the date with when the older release went live; a deletion sent twice does no harm.

```sql
INSERT INTO construction_organization.queue_jobs
  (id, workspace_id, type, payload, status, attempts, max_attempts,
   run_after, dedupe_key, created_at)
SELECT gen_random_uuid(), NULL, missed.type, missed.payload, 'queued', 0, 3,
       now(), missed.type || ':' || missed.subject, now()
  FROM (
    SELECT 'analytics.delete_user' AS type, user_id AS subject,
           jsonb_build_object('userId', user_id) AS payload
      FROM construction_organization.account_deletions
     WHERE deleted_at >= '2027-01-01T00:00:00+05:30'
    UNION ALL
    SELECT 'analytics.delete_company', deleted_workspace_id,
           jsonb_build_object('companyId', deleted_workspace_id,
                              'submissionId', gen_random_uuid())
      FROM construction_organization.company_deletions
     WHERE completed_at >= '2027-01-01T00:00:00+05:30'
  ) AS missed
ON CONFLICT DO NOTHING;
```

## Consequences

- PostHog becomes a processor of our customers' data and has to be named wherever we list ours.
- We cannot watch a recording of a session or see what someone clicked. When a screen needs that, we ask the customer or sign in as them.
- Nobody can be found in PostHog by name. Support looks up the id in our database first.
- We do not see who opens Sign up and leaves without finishing.
- Page views are undercounted where an ad blocker is on. Compare modules by their events, not by their page views.
- Some pages only pass the User on to another: `/app` opens the Dashboard for most of them. Both count as page views, so leave `/app` out when comparing pages.
- Renaming or moving a route would silently stop its event. A test checks that every route in the list exists, and that every route that approves or rejects a document is on it.
- `registerLogging` takes an observer of finished request lines, beside the sink that writes them. An observer that throws is logged and does not fail the request.
- PostHog's free plan has [1 million events a month and keeps them for a year](https://posthog.com/pricing). Page views will be most of them.
- Whiteboard is not covered. Its Students are often minors, so it needs a decision of its own.

## Open questions

1. **Is a switch that starts on enough?** The main duties of India's Digital Personal Data Protection Act, notice and consent among them, are [due to start in mid-May 2027](https://www.azbpartners.com/bank/indias-digital-personal-data-protection-act-phased-rollout-and-key-compliance-milestones/). A lawyer should say whether usage data then needs consent first. If it does, the switch starts off and the app asks.
2. **When do we pay for Company-level reports?** Counting Companies instead of Users in funnels and retention needs [group analytics, a paid add-on](https://posthog.com/docs/product-analytics/group-analytics). It waits until there are enough Companies to compare. PostHog's documentation does not say whether groups sent before the add-on is on can be used afterwards; ask them before the first event, and send the groups from the start if they can.
3. **Does sending after the response work on Vercel?** The line is finished as the request ends, when a function may be frozen. The app asks Vercel, as a write starts, to keep the function running until its event has been sent (`waitUntil`). It works in a production build on our own machine and has not been tried on Vercel.

## Considered options

- **Autocapture with masking:** no list of events to keep, but every new screen would leak until somebody masked it. Here a new screen sends nothing until somebody adds it.
- **Events from the browser:** simpler to add, but lost to ad blockers and counted before the server has agreed.
- **Reading the audit trail (CM-0080):** it has every change, back to the first day. But it does not say when staff were signed in as the customer, has no refusals, and holds names and pay beside each change.
- **Session replay with everything masked:** useful for finding confusing screens, but one missed mask shows someone's pay.
- **Our own tables and charts:** nothing leaves our database, but funnels and retention would have to be built.
- **The EU cloud:** new organizations there discard IP addresses from the start. We turn that on ourselves, and the project already exists.
