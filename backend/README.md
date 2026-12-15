# TaraPlan backend

The API runs on Fastify. Postgres migrations define durable tables for plans,
members, polls, options, checklist items, shared costs, contribution updates,
private proof metadata, and the legacy group expense flow.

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
deleting, and changing status. Shared costs also use Postgres. Finalization,
contributions and proof photos now use Postgres too (proof photos are limited
to 2 MB and stored in the database). Finalizing an event, editing its selected
time/location, owner deletion, group creation/joining, expense records, and
balances also use Postgres. Group expenses store centavo amounts, split shares,
and reload member names from the database.

Sign-in uses Supabase email links. The backend verifies each bearer token with
Supabase Auth, maps that verified account to the TaraPlan profile, and replaces
client-supplied user IDs before route handlers run. Demo sign-in is available
only for local development. Production API requests fail closed if Supabase
Auth is not configured.
