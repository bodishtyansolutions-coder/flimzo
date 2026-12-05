import "server-only";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import { getDb, schema as s } from "./db";

export function days(n: number) {
  return Array.from({ length: n }, (_, k) => {
    const d = new Date(Date.now() - (n - 1 - k) * 86400000);
    return d.toISOString().slice(0, 10);
  });
}

function fill(n: number, rows: { day: string; value: number }[]) {
  const m = new Map(rows.map((r) => [String(r.day).slice(0, 10), Number(r.value)]));
  return days(n).map((day) => ({ day, value: m.get(day) ?? 0 }));
}

const since = (n: number) => new Date(Date.now() - n * 86400000);

export async function dailySignups(n = 30) {
  const db = await getDb();
  const rows = await db
    .select({ day: sql<string>`to_char(${s.user.createdAt}, 'YYYY-MM-DD')`, value: sql<number>`count(*)::int` })
    .from(s.user)
    .where(gte(s.user.createdAt, since(n)))
    .groupBy(sql`1`);
  return fill(n, rows);
}

export async function dailyEvents(name: string, n = 30) {
  const db = await getDb();
  const rows = await db
    .select({ day: sql<string>`to_char(${s.event.createdAt}, 'YYYY-MM-DD')`, value: sql<number>`count(*)::int` })
    .from(s.event)
    .where(and(eq(s.event.name, name), gte(s.event.createdAt, since(n))))
    .groupBy(sql`1`);
  return fill(n, rows);
}

export async function dailyRevenue(n = 30) {
  const db = await getDb();
  const rows = await db
    .select({ day: sql<string>`to_char(${s.purchase.createdAt}, 'YYYY-MM-DD')`, value: sql<number>`coalesce(sum(${s.purchase.amountCents}),0)::int` })
    .from(s.purchase)
    .where(and(eq(s.purchase.status, "paid"), gte(s.purchase.createdAt, since(n))))
    .groupBy(sql`1`);
  return fill(n, rows);
}

export async function overview() {
  const db = await getDb();
  const one = async <T,>(q: Promise<T[]>) => (await q)[0];
  const users = await one(db.select({ n: sql<number>`count(*)::int` }).from(s.user));
  const users7 = await one(db.select({ n: sql<number>`count(*)::int` }).from(s.user).where(gte(s.user.createdAt, since(7))));
  const active = await one(
    db.select({ n: sql<number>`count(distinct coalesce(${s.event.userId}, ${s.event.anonId}))::int` }).from(s.event).where(gte(s.event.createdAt, since(1))),
  );
  const active30 = await one(
    db.select({ n: sql<number>`count(distinct coalesce(${s.event.userId}, ${s.event.anonId}))::int` }).from(s.event).where(gte(s.event.createdAt, since(30))),
  );
  const plays7 = await one(db.select({ n: sql<number>`count(*)::int` }).from(s.event).where(and(eq(s.event.name, "episode_started"), gte(s.event.createdAt, since(7)))));
  const rev30 = await one(db.select({ n: sql<number>`coalesce(sum(${s.purchase.amountCents}),0)::int` }).from(s.purchase).where(and(eq(s.purchase.status, "paid"), gte(s.purchase.createdAt, since(30)))));
  const revAll = await one(db.select({ n: sql<number>`coalesce(sum(${s.purchase.amountCents}),0)::int` }).from(s.purchase).where(eq(s.purchase.status, "paid")));
  const payers = await one(db.select({ n: sql<number>`count(distinct ${s.purchase.userId})::int` }).from(s.purchase).where(eq(s.purchase.status, "paid")));
  const passes = await one(db.select({ n: sql<number>`count(*)::int` }).from(s.wallet).where(gte(s.wallet.passUntil, new Date())));
  const waiting = await one(db.select({ n: sql<number>`count(*)::int` }).from(s.conversation).where(sql`${s.conversation.status} in ('waiting','open')`));
  const N = (x?: { n: number }) => Number(x?.n ?? 0);
  return {
    users: N(users),
    users7: N(users7),
    active: N(active),
    active30: N(active30),
    plays7: N(plays7),
    rev30: N(rev30),
    revAll: N(revAll),
    payers: N(payers),
    passes: N(passes),
    waiting: N(waiting),
  };
}

export async function funnel(n = 30) {
  const db = await getDb();
  const distinctBy = async (name: string) =>
    Number(
      (
        await db
          .select({ n: sql<number>`count(distinct coalesce(${s.event.userId}, ${s.event.anonId}))::int` })
          .from(s.event)
          .where(and(eq(s.event.name, name), gte(s.event.createdAt, since(n))))
      )[0]?.n ?? 0,
    );
  const visitors = await distinctBy("$pageview");
  const signups = Number((await db.select({ n: sql<number>`count(*)::int` }).from(s.user).where(gte(s.user.createdAt, since(n))))[0]?.n ?? 0);
  const watched = await distinctBy("episode_started");
  const paywall = await distinctBy("paywall_shown");
  const buyers = Number(
    (await db.select({ n: sql<number>`count(distinct ${s.purchase.userId})::int` }).from(s.purchase).where(and(eq(s.purchase.status, "paid"), gte(s.purchase.createdAt, since(n)))))[0]?.n ?? 0,
  );
  return [
    { label: "Visitors", value: visitors },
    { label: "Signed up", value: signups },
    { label: "Started an episode", value: watched },
    { label: "Reached a locked episode", value: paywall },
    { label: "Paid", value: buyers },
  ];
}

export async function topSeries(n = 30) {
  const db = await getDb();
  return db
    .select({ id: s.series.id, title: s.series.title, slug: s.series.slug, plays: sql<number>`count(*)::int` })
    .from(s.event)
    .innerJoin(s.series, eq(s.series.id, sql`${s.event.props}->>'seriesId'`))
    .where(and(eq(s.event.name, "episode_started"), gte(s.event.createdAt, since(n))))
    .groupBy(s.series.id, s.series.title, s.series.slug)
    .orderBy(desc(sql`count(*)`))
    .limit(10);
}

/** Viewers per episode number for one series: the drop-off curve. */
export async function dropOff(seriesId: string) {
  const db = await getDb();
  const rows = await db
    .select({ number: sql<number>`(${s.event.props}->>'number')::int`, n: sql<number>`count(distinct coalesce(${s.event.userId}, ${s.event.anonId}))::int` })
    .from(s.event)
    .where(and(eq(s.event.name, "episode_started"), sql`${s.event.props}->>'seriesId' = ${seriesId}`))
    .groupBy(sql`1`)
    .orderBy(sql`1`);
  return rows.filter((r) => r.number != null).map((r) => ({ number: Number(r.number), n: Number(r.n) }));
}

export async function eventCounts(n = 30) {
  const db = await getDb();
  return db
    .select({ name: s.event.name, n: sql<number>`count(*)::int` })
    .from(s.event)
    .where(gte(s.event.createdAt, since(n)))
    .groupBy(s.event.name)
    .orderBy(desc(sql`count(*)`));
}
