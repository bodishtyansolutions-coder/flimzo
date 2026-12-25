import "server-only";
import { eq, gte, sql } from "drizzle-orm";
import { getDb, newId, schema, type DB } from "./db";

export type Limits = {
  paidOn: boolean; // nothing that costs money runs while this is off
  dayUsd: number;
  tries: number;
  faceMin: number; // 0..1, lower means more forgiving
};
export const DEFAULT_LIMITS: Limits = { paidOn: false, dayUsd: 10, tries: 3, faceMin: 0.45 };

export async function getLimits(db?: DB): Promise<Limits> {
  const d = db ?? (await getDb());
  const [r] = await d.select().from(schema.setting).where(eq(schema.setting.key, "limits"));
  return { ...DEFAULT_LIMITS, ...((r?.value as Partial<Limits>) ?? {}) };
}

export async function saveLimits(value: Limits) {
  const db = await getDb();
  await db.insert(schema.setting).values({ key: "limits", value }).onConflictDoUpdate({ target: schema.setting.key, set: { value } });
}

/** Days run on UTC so every server agrees when a new one starts. */
export const dayStart = (d = new Date()) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));

export async function spentToday(db: DB) {
  const [r] = await db.select({ usd: sql<number>`coalesce(sum(${schema.spend.usd}), 0)::float8` }).from(schema.spend).where(gte(schema.spend.at, dayStart()));
  return Number(r.usd);
}

/**
 * Books money before it is spent. Returns the booking id, or the reason it is not allowed.
 * The lock makes two shots starting together unable to pass the daily limit.
 */
export async function book(entry: { provider: string; kind: string; usd: number; takeId?: string }): Promise<{ id: string } | { stop: string }> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(728114)`);
    const limits = await getLimits(tx as unknown as DB);
    if (entry.usd > 0 && !limits.paidOn) return { stop: "Paid services are switched off in Costs" };
    const spent = await spentToday(tx as unknown as DB);
    if (entry.usd > 0 && spent + entry.usd > limits.dayUsd + 1e-9) return { stop: `Today's limit of $${limits.dayUsd.toFixed(2)} is reached` };
    const id = newId("sp");
    await tx.insert(schema.spend).values({ id, ...entry });
    return { id };
  });
}

/** The service refused the job, so nothing was charged. */
export async function unbook(id: string) {
  await (await getDb()).delete(schema.spend).where(eq(schema.spend.id, id));
}

/** Replaces a booked amount with what the job really cost. */
export async function settle(id: string, usd: number) {
  await (await getDb()).update(schema.spend).set({ usd }).where(eq(schema.spend.id, id));
}
