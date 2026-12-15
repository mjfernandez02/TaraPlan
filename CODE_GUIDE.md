# TaraPlano code map

This guide points to the main places to look when changing the app. Most files are kept under 300 lines so each one has one clear job.

## Frontend

- `frontend/src/App.tsx` connects the pages and decides which page is shown.
- `frontend/src/pages/` contains full screens: home, sign in, plans list, invitation, plan creation, and a plan's voting/date details.
- `frontend/src/components/` contains pieces reused by screens, plus the event and voting dialogs.
- `frontend/src/hooks/useAppController.ts` handles navigation, sign-in, invitations, plans, and shared app state.
- `frontend/src/hooks/useEventActions.ts` handles event edits, checklist/cost updates, and contribution proof uploads.
- `frontend/src/api.ts` is the shared frontend API request helper and date formatting functions.
- `frontend/src/styles/` contains CSS grouped by screen or feature. `App.css` imports those files.
- `frontend/src/planTypes.ts` describes the shared data used by frontend screens.

## Backend

- `backend/src/server.ts` starts the server.
- `backend/src/app.ts` creates and configures the Fastify app.
- `backend/src/routes/` contains API endpoints grouped by feature.
- `backend/src/domain.ts` contains shared data types and helpers used by route handlers.

## Where to start

- To change text or layout on a page, find its file in `frontend/src/pages/`.
- To change a dialog, find the matching dialog component in `frontend/src/components/`.
- To change the API behavior for a feature, find the matching file in `backend/src/routes/`.
- To change how the frontend calls the backend, start at `frontend/src/api.ts`.

The backend currently uses in-memory demo data. Restarting it clears that data; persistent storage and production authentication are separate follow-up work.
