# TaraPlan

TaraPlan helps a group plan an outing from the first idea through the confirmed event. The frontend is a Vite + React app; the backend is a Fastify API backed by Supabase Auth and Postgres in deployed environments.

## Run locally

Open two terminals from the repository root:

```sh
cd backend
npm install
npm run dev
```

```sh
cd frontend
npm install
npm run dev
```

The frontend runs at `http://localhost:5173`; the API runs at `http://localhost:3001`. For email-link sign-in, configure the local Supabase values from the relevant `.env.example` files and allow `http://localhost:5173/auth/callback` in Supabase Auth. Local-only demo sign-in is available when Supabase Auth is not configured; without `DATABASE_URL`, API data is temporary and resets when the backend restarts.

See [backend/README.md](backend/README.md) for database setup, deployment configuration, and API behavior. The unused legacy `/groups` expense API has been retired; its existing database tables are retained for now, and no stored records are removed.
