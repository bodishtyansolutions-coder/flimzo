import "server-only";
import fs from "node:fs";
import path from "node:path";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";

export type DB = PgDatabase<PgQueryResultHKT, typeof schema>;
type Holder = { db?: Promise<DB> };
const holder: Holder = ((globalThis as unknown as { __studio?: Holder }).__studio ??= {});
const migrations = { migrationsFolder: path.join(process.cwd(), "drizzle"), migrationsSchema: "studio_migrations" };

async function open(): Promise<DB> {
  const url = process.env.DATABASE_URL;
  let db: DB;
  if (url) {
    const { default: postgres } = await import("postgres");
    const { drizzle } = await import("drizzle-orm/postgres-js");
    const local = /@(localhost|127\.0\.0\.1|\[::1\])[:/]/.test(url);
    const client = postgres(url, {
      prepare: false, // Supabase's transaction pooler
      max: Number(process.env.DB_POOL_MAX) || 5,
      idle_timeout: 20,
      connect_timeout: 15,
      ssl: local || /sslmode=disable/.test(url) ? false : "require",
      onnotice: () => {},
    });
    const pg = drizzle(client, { schema });
    // online, tables are updated during the build (scripts/migrate.mjs)
    if (process.env.NODE_ENV !== "production") await (await import("drizzle-orm/postgres-js/migrator")).migrate(pg, migrations);
    db = pg as unknown as DB;
  } else {
    if (process.env.VERCEL) throw new Error("DATABASE_URL is missing. The studio needs a real database online.");
    const { PGlite } = await import("@electric-sql/pglite");
    const { drizzle } = await import("drizzle-orm/pglite");
    const dir = process.env.STUDIO_DATA_DIR ?? path.join(process.cwd(), ".data");
    fs.mkdirSync(dir, { recursive: true });
    const lite = drizzle(new PGlite(path.join(dir, "db")), { schema });
    await (await import("drizzle-orm/pglite/migrator")).migrate(lite, migrations);
    db = lite as unknown as DB;
  }
  await (await import("./seed")).seed(db);
  return db;
}

export function getDb(): Promise<DB> {
  holder.db ??= open().catch((e) => {
    holder.db = undefined;
    throw e;
  });
  return holder.db;
}

export const newId = (prefix: string) => `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`;
export { schema };
