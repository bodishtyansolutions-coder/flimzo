import "server-only";
import path from "node:path";
import * as schema from "./schema";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";

export type DB = PgDatabase<PgQueryResultHKT, typeof schema>;

type Holder = { db?: DB; ready?: Promise<void>; migrated?: number; demo?: string };
const g = globalThis as unknown as { __flimzo?: Holder };
const holder: Holder = (g.__flimzo ??= {});

export const usingLocalDb = !process.env.DATABASE_URL;

/** Number of migrations on disk; when it grows (new code synced in), a running dev server migrates again. */
function migrationCount(): number {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fs = require("node:fs");
    return JSON.parse(fs.readFileSync(path.join(process.cwd(), "drizzle", "meta", "_journal.json"), "utf8")).entries.length;
  } catch {
    return 0;
  }
}

function create(): DB {
  const migrationsFolder = path.join(process.cwd(), "drizzle");
  if (process.env.DATABASE_URL) {
    // Supabase / any Postgres
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const pg = require("postgres");
    const postgres = pg.default ?? pg; // ESM package: the client is its default export
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { drizzle } = require("drizzle-orm/postgres-js");
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { migrate } = require("drizzle-orm/postgres-js/migrator");
    const url = process.env.DATABASE_URL;
    const local = /@(localhost|127\.0\.0\.1|\[::1\])[:/]/.test(url);
    const client = postgres(url, {
      prepare: false, // required by Supabase's transaction pooler (port 6543)
      max: Number(process.env.DB_POOL_MAX) || 5,
      // Supabase's transaction pooler hands each query to whichever database connection is free, so queries
      // must not be pipelined on one connection (that left statements half-sent and tables locked)
      max_pipeline: 1,
      idle_timeout: 20,
      connect_timeout: 15,
      ssl: local || /sslmode=disable/.test(url) ? false : "require",
      onnotice: () => {},
    });
    const db = drizzle(client, { schema }) as DB;
    holder.migrated = migrationCount();
    // live sites migrate during the build (npm run build → scripts/migrate.mjs), so many server copies
    // never race each other; set MIGRATE_ON_START=1 to migrate when the server starts instead
    const migrateNow = process.env.NODE_ENV !== "production" || process.env.MIGRATE_ON_START === "1";
    holder.ready = (async () => {
      if (migrateNow) await migrate(db, { migrationsFolder });
      await (await import("./seed")).seed(db);
    })();
    return db;
  }
  // Local embedded Postgres (PGlite), zero setup
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { PGlite } = require("@electric-sql/pglite");
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { drizzle } = require("drizzle-orm/pglite");
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { migrate } = require("drizzle-orm/pglite/migrator");
  const dataDir = path.join(process.cwd(), ".data", "pglite");
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require("node:fs").mkdirSync(dataDir, { recursive: true });
  const client = new PGlite(dataDir);
  const db = drizzle(client, { schema }) as DB;
  holder.migrated = migrationCount();
  holder.ready = (async () => {
    await migrate(db, { migrationsFolder });
    await (await import("./seed")).seed(db);
  })();
  return db;
}

/** Returns the database once migrations and the first-run seed are done. */
export async function getDb(): Promise<DB> {
  if (!holder.db) holder.db = create();
  else if (process.env.NODE_ENV !== "production") {
    const n = migrationCount();
    if (n !== holder.migrated) {
      holder.migrated = n;
      const prev = holder.ready;
      const db = holder.db;
      holder.ready = (async () => {
        await prev;
        const folder = path.join(process.cwd(), "drizzle");
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { migrate } = usingLocalDb ? require("drizzle-orm/pglite/migrator") : require("drizzle-orm/postgres-js/migrator");
        await migrate(db, { migrationsFolder: folder });
        await (await import("./seed")).seed(db!);
      })();
    }
    // development only: the demo series built from Pexels footage
    const { DEMO_VERSION } = await import("./demo");
    if (holder.demo !== DEMO_VERSION) {
      holder.demo = DEMO_VERSION;
      const prev = holder.ready;
      const db = holder.db;
      holder.ready = (async () => {
        await prev;
        await (await import("./demo")).seedDemo(db!).catch((e) => console.error("demo series", e));
      })();
    }
  }
  try {
    await holder.ready;
  } catch (e) {
    holder.db = undefined;
    holder.ready = undefined;
    throw e;
  }
  return holder.db!;
}

/** Synchronous handle for libraries that need it (Better Auth). */
export function dbHandle(): DB {
  if (!holder.db) holder.db = create();
  return holder.db;
}

export { schema };
