// Applies database migrations (drizzle/*.sql) to Supabase or any Postgres.
// Runs automatically before `npm run build`; also runnable on its own: `npm run db:migrate`.
// Uses DIRECT_URL when set (Supabase "Session pooler" or direct connection, best for schema changes),
// otherwise DATABASE_URL. Without either, it does nothing: local development uses the built-in database.
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";

const url = process.env.DIRECT_URL || process.env.DATABASE_URL;
if (!url) {
  console.log("[migrate] no DATABASE_URL, skipping (local database migrates itself)");
  process.exit(0);
}
const local = /@(localhost|127\.0\.0\.1|\[::1\])[:/]/.test(url);
const sql = postgres(url, { max: 1, max_pipeline: 1, prepare: false, ssl: local || /sslmode=disable/.test(url) ? false : "require", onnotice: () => {} });
try {
  const started = Date.now();
  await migrate(drizzle(sql), { migrationsFolder: "drizzle" });
  console.log(`[migrate] database is up to date (${Date.now() - started} ms)`);
} catch (e) {
  console.error("[migrate] failed:", e.message);
  process.exitCode = 1;
} finally {
  await sql.end({ timeout: 5 });
}
