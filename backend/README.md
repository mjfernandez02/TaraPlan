# TaraPlan backend

The API runs on Fastify. Postgres migrations define durable tables for plans,
members, polls, options, checklist items, shared costs, contribution updates,
and private proof metadata. The retired group-expense endpoints are not mounted; existing legacy group tables are retained and no data is dropped.

## Local database setup

1. Create a Supabase project and copy `backend/.env.example` to `backend/.env`.
2. Set `DATABASE_URL` to the project's **Session pooler** connection string.
   Keep the database password private; never commit `.env`.
3. Set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` from the project's API
   settings. The publishable key can also be called the anon key.
4. Set `SUPABASE_SERVICE_ROLE_KEY` from the backend-only secret settings. It is
   used only when someone deletes their account; never expose it to the browser.
5. From this folder, run `npm install` and `npm run db:migrate`, then start with
   `npm run dev`.

Copy `frontend/.env.example` to `frontend/.env` and set the same project URL and
publishable key plus the API URL. Put the `VITE_` values in Vercel and the
backend values in Render. Supabase Auth's allowed redirect URLs must include
`http://localhost:5173/auth/callback` and your deployed site's
`/auth/callback` URL. The email template should keep Supabase's default
confirmation link so each one-time email link signs the user in.

The server also applies any pending migrations on startup when `DATABASE_URL` is
set. The migration runner records applied filenames and uses a Postgres advisory
lock so concurrent server starts do not apply a migration twice. If migration
`001` was run directly in Supabase, the runner recognizes its core tables and
registers it before applying later migrations.

## Current implementation boundary

Identity/profile, plan creation/list/detail/invitation responses, date replies,
time suggestions, plan options, and votes now read and write Postgres when
`DATABASE_URL` is set. Checklist items also use Postgres for adding, editing,
deleting, and changing status. Shared costs support optional member assignment
and planned/paid status, persisted alongside each title and amount. Costs marked
paid also record the member who paid them. Reimbursements record a payer,
recipient, amount, reported status, optional proof photo, and planner verification.
Paid costs are split evenly across current members; only planner-verified payments
change suggested balances. Proof photos are limited to 2 MB and stored in the
database. Finalization and legacy contribution records also use Postgres.
Finalizing an event, editing its selected
time/location, organizer edits to an unfinalized plan, reopening a closed date
poll, and owner deletion also use Postgres. Changing a plan between poll and
fixed-date modes clears date and time replies; ordinary title, note, and deadline
edits preserve them. The old `/groups` expense API is retired. Its database
schema remains in the migration history and existing deployments; no stored
records are dropped by this change.

Sign-in uses Supabase email links. The backend verifies each bearer token with
Supabase Auth, maps that verified account to the TaraPlan profile, and replaces
client-supplied user IDs before route handlers run. Demo sign-in is available
only for local development. Production API requests fail closed if Supabase
Auth is not configured.

Plan creation requires an `Idempotency-Key` header.
The frontend reuses that key when the same JSON submission is retried and the
backend replays the original response for 24 hours. A key cannot be reused for
a different request. In Postgres mode, retry records are stored in the database
and coordinated across API instances; local demo mode keeps them in process
memory.

Payment proof photos are private to signed-in members of their plan; membership
is checked every time a photo is viewed. Payers can replace or remove their own
proof; the planner alone can mark it reviewed. Proof photos are deleted from
active database records when the payment, member/account, or plan is deleted.
The app does not currently apply an automatic expiry period. See
[`docs/settlement-model.md`](../docs/settlement-model.md) for balance rules and
how earlier contribution records are treated.

The API allows the production TaraPlan Vercel origin and local Vite origins by
default. Add custom frontend domains or exact Vercel preview origins to
`CORS_ORIGINS` in Render as a comma-separated list. Authenticated writes are
limited to 120 per account per minute, group-code attempts to 10 per account
per 15 minutes, and invitation responses to 20 per account per 15 minutes.
These limits are stored in process memory and reset on restart; use shared
storage before running multiple API instances.

Date-only plan rules use `APP_TIME_ZONE` (default `Asia/Manila`) when checking
whether a proposed event date or voting deadline is in the past. Set the same
timezone in Render if the app's primary audience moves to another region. The
`/health` reports that the process is running; `/ready` checks the database
connection and production Supabase Auth and account-deletion configuration,
returning `503` when required services are unavailable. Use `/ready` as the
deployment readiness check.
