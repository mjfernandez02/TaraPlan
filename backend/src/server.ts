import "dotenv/config";
import { app } from "./app.js";
import "./routes/identity.js";
import "./routes/plans.js";
import "./routes/needs.js";
import "./routes/costs.js";
import "./routes/contributions.js";
import "./routes/options.js";
import "./routes/availability.js";
import "./routes/groups.js";
import { closeDatabase, database, migrateDatabase } from "./database.js";
import { supabaseAuthConfigured } from "./auth.js";

const port = Number(process.env.PORT ?? 3001);

if (database) {
  await migrateDatabase();
  app.log.warn(
    "Postgres is connected for identity, plans/invites, polls, checklist, shared costs, contributions/proof photos, event finalization, groups, and group expenses.",
  );
} else {
  app.log.warn(
    "DATABASE_URL is not set; API data is temporary and will be lost on restart.",
  );
}

if (!supabaseAuthConfigured)
  app.log.warn("Supabase Auth is not configured; demo sign-in is available only outside production.");

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    void app.close().finally(closeDatabase);
  });
}

await app.listen({ port, host: "0.0.0.0" });
