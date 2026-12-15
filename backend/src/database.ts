import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { Pool } from "pg";

const connectionString = process.env.DATABASE_URL?.trim();

/** A missing URL keeps local UI work usable, but all data is still temporary. */
export const database = connectionString
  ? new Pool({
      connectionString,
      max: Number(process.env.DATABASE_POOL_SIZE ?? 5),
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
      application_name: "taraplano-api",
    })
  : null;

const migrationsDirectory = fileURLToPath(
  new URL("../migrations/", import.meta.url),
);

/** Applies each SQL migration once, serializing concurrent deploy instances. */
export async function migrateDatabase() {
  if (!database) throw new Error("DATABASE_URL is required to run migrations.");

  const client = await database.connect();
  let hasLock = false;
  try {
    await client.query("SELECT pg_advisory_lock($1::bigint)", [74290115]);
    hasLock = true;
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        filename text PRIMARY KEY,
        applied_at timestamptz NOT NULL DEFAULT now()
      )
    `);

    const files = (await readdir(migrationsDirectory))
      .filter((name) => /^\d+_[a-z0-9_-]+\.sql$/i.test(name))
      .sort();
    const applied = await client.query<{ filename: string }>(
      "SELECT filename FROM schema_migrations",
    );
    const alreadyApplied = new Set(applied.rows.map((row) => row.filename));

    // If the first schema was run directly in Supabase SQL Editor, register it
    // as the baseline so startup can safely continue with later migrations.
    if (!alreadyApplied.has("001_initial_schema.sql")) {
      const baseline = await client.query<{ ready: boolean }>(
        `SELECT to_regclass('public.app_users') IS NOT NULL
            AND to_regclass('public.plans') IS NOT NULL
            AND to_regclass('public.plan_members') IS NOT NULL
            AND to_regclass('public.plan_options') IS NOT NULL
            AND to_regclass('public.groups') IS NOT NULL AS ready`,
      );
      if (baseline.rows[0]?.ready) {
        await client.query(
          "INSERT INTO schema_migrations (filename) VALUES ('001_initial_schema.sql') ON CONFLICT DO NOTHING",
        );
        alreadyApplied.add("001_initial_schema.sql");
      }
    }

    for (const filename of files) {
      if (alreadyApplied.has(filename)) continue;
      const sql = await readFile(
        new URL(`../migrations/${filename}`, import.meta.url),
        "utf8",
      );
      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query(
          "INSERT INTO schema_migrations (filename) VALUES ($1)",
          [filename],
        );
        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      }
      console.info(`Applied database migration: ${filename}`);
    }
  } finally {
    try {
      if (hasLock)
        await client.query("SELECT pg_advisory_unlock($1::bigint)", [74290115]);
    } finally {
      client.release();
    }
  }
}

export async function closeDatabase() {
  await database?.end();
}
