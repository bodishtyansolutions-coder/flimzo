// Creates or updates the studio's tables (schema "studio"). Runs before every online build.
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";

const url = process.env.DIRECT_URL || process.env.DATABASE_URL;
if (!url) {
  console.log("[migrate] no DATABASE_URL, skipping (the local database updates itself)");
  process.exit(0);
}
const local = /@(localhost|127\.0\.0\.1|\[::1\])[:/]/.test(url);
const sql = postgres(url, { max: 1, prepare: false, ssl: local || /sslmode=disable/.test(url) ? false : "require", onnotice: () => {} });
try {
  await migrate(drizzle(sql), { migrationsFolder: "drizzle", migrationsSchema: "studio_migrations" });
  console.log("[migrate] studio tables are up to date");
} catch (e) {
  console.error("[migrate] failed:", e.message);
  process.exitCode = 1;
} finally {
  await sql.end({ timeout: 5 });
}
