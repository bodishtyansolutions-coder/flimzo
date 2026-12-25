import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq, gt, lt, sql } from "drizzle-orm";
import { getDb, schema } from "./db";
import { newToken, tokenHash } from "./secret";

const COOKIE = "flimza_studio";
const DAYS = 30;

export const signedIn = cache(async () => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return false;
  const db = await getDb();
  const rows = await db
    .select({ t: schema.session.tokenHash })
    .from(schema.session)
    .where(and(eq(schema.session.tokenHash, tokenHash(token)), gt(schema.session.expiresAt, new Date())));
  return rows.length > 0;
});

/** For pages. */
export async function requireOwner() {
  if (!(await signedIn())) redirect("/login");
}

/** For actions and routes. */
export async function assertOwner() {
  if (!(await signedIn())) throw new Error("Please sign in again.");
}

export async function startSession() {
  const db = await getDb();
  const token = newToken();
  const expiresAt = new Date(Date.now() + DAYS * 864e5);
  await db.delete(schema.session).where(lt(schema.session.expiresAt, new Date()));
  await db.insert(schema.session).values({ tokenHash: tokenHash(token), expiresAt });
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" && !process.env.STUDIO_ALLOW_HTTP, path: "/", expires: expiresAt });
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await (await getDb()).delete(schema.session).where(eq(schema.session.tokenHash, tokenHash(token)));
  jar.delete(COOKIE);
}

/** Counts a password attempt. Returns false after 8 in 10 minutes, for this visitor or 40 for everyone. */
export async function allowAttempt() {
  const h = await headers();
  // Vercel sets x-real-ip itself, so visitors cannot fake it there
  const who = process.env.VERCEL ? (h.get("x-real-ip") ?? "unknown") : "local";
  const db = await getDb();
  const hit = async (key: string, max: number) => {
    const resetAt = new Date(Date.now() + 10 * 60e3);
    const [r] = await db
      .insert(schema.attempt)
      .values({ key, count: 1, resetAt })
      .onConflictDoUpdate({
        target: schema.attempt.key,
        set: {
          count: sql`case when ${schema.attempt.resetAt} < now() then 1 else ${schema.attempt.count} + 1 end`,
          resetAt: sql`case when ${schema.attempt.resetAt} < now() then excluded.reset_at else ${schema.attempt.resetAt} end`,
        },
      })
      .returning();
    return r.count <= max;
  };
  const mine = await hit(`login:${tokenHash(who)}`, 8);
  return (await hit("login:all", 40)) && mine;
}

export async function clearAttempts() {
  await (await getDb()).delete(schema.attempt);
}
