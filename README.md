# Ambagan

Ambagan is a shared-expense app for groups. This repository currently contains a Vite + React frontend and a Fastify API prototype.

## Run locally

Open two terminals:

```powershell
cd frontend
npm install
npm run dev
```

```powershell
cd backend
npm install
npm run dev
```

Vite serves the frontend at `http://localhost:5173`; the API serves at `http://localhost:3001` and exposes `GET /health`.

The first implementation supports a local demo identity, creating groups, joining with a share code, recording an equal-split expense, and viewing net balances and suggested paybacks. API data is held in memory and resets whenever the backend restarts. Authentication and PostgreSQL persistence are not configured yet, so this prototype is for local development only.
