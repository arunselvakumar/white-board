# CM-0064 — Production is served on the Vercel address

- Status: accepted (2026-12-21, the owner asked for it)
- Date: 2026-12-21
- Relates to: [CM-0001](CM-0001-app-and-schemas.md) (the app and its Vercel project), [CM-0002](CM-0002-company-workspace-and-mobile-otp.md) (sign-in on Better Auth)

## Context

Construction Management's production deploys were checked on `https://web.white-board.io`. The owner no longer holds that domain. The Vercel project also answers on its own address, `https://construction-management-peach.vercel.app`, but Better Auth refused every sign-in from it ("Invalid origin"): that address was not among the trusted origins, which came from `BETTER_AUTH_URL` and the domain Vercel reports as the project's production URL.

## Decision

1. **Production's public origin is `https://construction-management-peach.vercel.app`** (`CONSTRUCTION_PRODUCTION_ORIGIN` in `@repo/auth`). When `VERCEL_ENV` is `production` and `BETTER_AUTH_URL` is unset, links in emails and invitations point there.
2. **Production always trusts that origin**, even when `BETTER_AUTH_URL` names another one, so a stale setting cannot lock everyone out.
3. **`BETTER_AUTH_URL` stays an override**, for local development, tests and a future custom domain. On Vercel it should be unset.
4. Previews keep their branch URL. The deploy workflow's health check calls the Vercel address.

## Consequences

- Remove `BETTER_AUTH_URL` (and the `web.white-board.io` domain) from the Vercel project's Production settings; otherwise links keep pointing at the old domain, though sign-in works.
- Moving to a custom domain later means setting `BETTER_AUTH_URL` to it and changing `CONSTRUCTION_PRODUCTION_ORIGIN` and the deploy check.
- Links already sent to people (invitations, password resets) that point at `web.white-board.io` no longer work; they have to be sent again.
