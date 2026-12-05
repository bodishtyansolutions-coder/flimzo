import "server-only";
import { headers } from "next/headers";

/**
 * Small fixed-window limiter. It stops floods from one visitor (password guessing, chat spam, fake clicks).
 * - Local database: counts in server memory.
 * - Supabase / any Postgres (DATABASE_URL set): counts in the rate_limit table, so every server
 *   instance shares the same limits (needed on Vercel and other hosts that run many copies).
 * If the database can't be reached the memory counter takes over, so a database hiccup never locks people out.
 */
type Hit = { n: number; reset: number };
type Result = { ok: boolean; retryAfter: number };
const store: Map<string, Hit> = ((globalThis as { __flzRate?: Map<string, Hit> }).__flzRate ??= new Map());
let sweep = 0;
let dbSweep = 0;

function memoryHit(key: string, max: number, windowSec: number): Result {
  const now = Date.now();
  if (now - sweep > 60_000) {
    sweep = now;
    for (const [k, v] of store) if (v.reset < now) store.delete(k);
  }
  const h = store.get(key);
  if (!h || h.reset < now) {
    store.set(key, { n: 1, reset: now + windowSec * 1000 });
    return { ok: true, retryAfter: 0 };
  }
  h.n++;
  return h.n <= max ? { ok: true, retryAfter: 0 } : { ok: false, retryAfter: Math.ceil((h.reset - now) / 1000) };
}

async function dbHit(key: string, max: number, windowSec: number): Promise<Result> {
  const { getDb } = await import("./db");
  const { sql } = await import("drizzle-orm");
  const db = await getDb();
  const k = key.slice(0, 300);
  const res = await db.execute(sql`
    insert into rate_limit (key, count, reset_at) values (${k}, 1, now() + make_interval(secs => ${windowSec}))
    on conflict (key) do update set
      count = case when rate_limit.reset_at < now() then 1 else rate_limit.count + 1 end,
      reset_at = case when rate_limit.reset_at < now() then excluded.reset_at else rate_limit.reset_at end
    returning count, extract(epoch from (reset_at - now()))::int as left`);
  const rows = (Array.isArray(res) ? res : (res as { rows: unknown[] }).rows) as { count: number; left: number }[];
  const row = rows[0];
  if (Date.now() - dbSweep > 10 * 60_000) {
    dbSweep = Date.now();
    db.execute(sql`delete from rate_limit where reset_at < now() - interval '1 hour'`).catch(() => {});
  }
  const n = Number(row?.count ?? 1);
  return n <= max ? { ok: true, retryAfter: 0 } : { ok: false, retryAfter: Math.max(1, Number(row?.left ?? windowSec)) };
}

/** Records one request for `key` and says whether it is still within `max` per `windowSec`. */
export async function hit(key: string, max: number, windowSec: number): Promise<Result> {
  if (process.env.DATABASE_URL) {
    try {
      return await dbHit(key, max, windowSec);
    } catch (e) {
      console.error("rate limit store", e);
    }
  }
  return memoryHit(key, max, windowSec);
}

/** Storage for Better Auth's login limits, shared the same way. */
export const authRateLimitStorage = {
  consume: async (key: string, rule: { window: number; max: number }) => {
    const r = await hit(`auth:${key}`, rule.max, rule.window);
    return { allowed: r.ok, retryAfter: r.ok ? null : r.retryAfter };
  },
};

/** The visitor's address as the host reports it. Set TRUSTED_IP_HEADER (e.g. cf-connecting-ip) behind a proxy. */
export async function clientIp() {
  const h = await headers();
  const trusted = process.env.TRUSTED_IP_HEADER;
  if (trusted) return h.get(trusted)?.trim() || "unknown";
  return h.get("x-real-ip")?.trim() || (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || "local";
}

/** Limit by visitor address. Returns a ready 429 response when over, else null. */
export async function limit(name: string, max: number, windowSec: number, extra = "") {
  const r = await hit(`${name}:${await clientIp()}:${extra}`, max, windowSec);
  return r.ok ? null : Response.json({ ok: false, error: "Too many tries. Please wait a moment and try again." }, { status: 429, headers: { "retry-after": String(r.retryAfter) } });
}

/** Same check for server actions: true when the visitor is over the limit. */
export async function tooMany(name: string, max: number, windowSec: number, extra = "") {
  return !(await hit(`${name}:${await clientIp()}:${extra}`, max, windowSec)).ok;
}

/** Reads a JSON body with a size cap so oversized posts can't fill memory or the database. */
export async function readJson<T = Record<string, unknown>>(req: Request, maxBytes = 16_384): Promise<T | null> {
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > maxBytes) return null;
  const text = await req.text().catch(() => "");
  if (text.length > maxBytes) return null;
  try {
    const v = JSON.parse(text);
    return v && typeof v === "object" ? (v as T) : null;
  } catch {
    return null;
  }
}

export function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
