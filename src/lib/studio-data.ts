import "server-only";
import { and, eq, gte, inArray, sql } from "drizzle-orm";
import { getDb, schema as s } from "./db";
import { days } from "./metrics";

const sid = sql<string>`${s.event.props}->>'seriesId'`;

/** Per-series numbers for the Studio library, in a few grouped queries. */
export async function libraryStats(ids: string[]) {
  const out = new Map<string, { eps: number; live: number; views7: number; list: number; reminders: number }>();
  if (!ids.length) return out;
  const db = await getDb();
  const since = new Date(Date.now() - 7 * 86400000);
  const eps = await db
    .select({ id: s.episode.seriesId, n: sql<number>`count(*)::int`, live: sql<number>`count(*) filter (where ${s.episode.status} = 'published' and (${s.episode.releaseAt} is null or ${s.episode.releaseAt} <= now()))::int` })
    .from(s.episode)
    .where(inArray(s.episode.seriesId, ids))
    .groupBy(s.episode.seriesId);
  const views = await db.select({ id: sid, n: sql<number>`count(*)::int` }).from(s.event).where(and(eq(s.event.name, "episode_started"), gte(s.event.createdAt, since))).groupBy(sid);
  const list = await db.select({ id: s.myList.seriesId, n: sql<number>`count(*)::int` }).from(s.myList).groupBy(s.myList.seriesId);
  const rem = await db.select({ id: s.reminder.seriesId, n: sql<number>`count(*)::int` }).from(s.reminder).groupBy(s.reminder.seriesId);
  const m = (rows: { id: string | null; n: number }[]) => new Map(rows.map((r) => [r.id ?? "", Number(r.n)]));
  const v = m(views), l = m(list), r = m(rem);
  const e = new Map(eps.map((x) => [x.id, x]));
  for (const id of ids) out.set(id, { eps: Number(e.get(id)?.n ?? 0), live: Number(e.get(id)?.live ?? 0), views7: v.get(id) ?? 0, list: l.get(id) ?? 0, reminders: r.get(id) ?? 0 });
  return out;
}

export async function seriesStats(seriesId: string, coinPrice: number) {
  const db = await getDb();
  const since30 = new Date(Date.now() - 30 * 86400000);
  const one = async (q: Promise<{ n: number }[]>) => Number((await q)[0]?.n ?? 0);
  const starts = await one(db.select({ n: sql<number>`count(*)::int` }).from(s.event).where(and(eq(s.event.name, "episode_started"), sql`${sid} = ${seriesId}`, gte(s.event.createdAt, since30))));
  const viewers = await one(db.select({ n: sql<number>`count(distinct coalesce(${s.event.userId}, ${s.event.anonId}))::int` }).from(s.event).where(and(eq(s.event.name, "episode_started"), sql`${sid} = ${seriesId}`, gte(s.event.createdAt, since30))));
  const completes = await one(db.select({ n: sql<number>`count(*)::int` }).from(s.progress).where(and(eq(s.progress.seriesId, seriesId), eq(s.progress.completed, true))));
  const watchers = await one(db.select({ n: sql<number>`count(distinct ${s.progress.userId})::int` }).from(s.progress).where(eq(s.progress.seriesId, seriesId)));
  const list = await one(db.select({ n: sql<number>`count(*)::int` }).from(s.myList).where(eq(s.myList.seriesId, seriesId)));
  const reminders = await one(db.select({ n: sql<number>`count(*)::int` }).from(s.reminder).where(eq(s.reminder.seriesId, seriesId)));
  const likes = await one(db.select({ n: sql<number>`count(*)::int` }).from(s.like).innerJoin(s.episode, eq(s.episode.id, s.like.episodeId)).where(eq(s.episode.seriesId, seriesId)));
  const comments = await one(db.select({ n: sql<number>`count(*)::int` }).from(s.comment).innerJoin(s.episode, eq(s.episode.id, s.comment.episodeId)).where(eq(s.episode.seriesId, seriesId)));
  const unlocks = await one(db.select({ n: sql<number>`count(*)::int` }).from(s.unlock).innerJoin(s.episode, eq(s.episode.id, s.unlock.episodeId)).where(eq(s.episode.seriesId, seriesId)));
  const ratings = await db.select({ v: s.rating.value, n: sql<number>`count(*)::int` }).from(s.rating).where(eq(s.rating.seriesId, seriesId)).groupBy(s.rating.value);
  const daily = await db
    .select({ day: sql<string>`to_char(${s.event.createdAt}, 'YYYY-MM-DD')`, value: sql<number>`count(*)::int` })
    .from(s.event)
    .where(and(eq(s.event.name, "episode_started"), sql`${sid} = ${seriesId}`, gte(s.event.createdAt, since30)))
    .groupBy(sql`1`);
  const dm = new Map(daily.map((d) => [d.day, Number(d.value)]));
  const perEp = await db
    .select({ n: sql<number>`(${s.event.props}->>'number')::int`, value: sql<number>`count(*)::int` })
    .from(s.event)
    .where(and(eq(s.event.name, "episode_started"), sql`${sid} = ${seriesId}`))
    .groupBy(sql`1`);
  const rate = (v: number) => Number(ratings.find((r) => r.v === v)?.n ?? 0);
  return {
    starts,
    viewers,
    completes,
    watchers,
    list,
    reminders,
    likes,
    comments,
    unlocks,
    coins: unlocks * coinPrice,
    love: rate(2),
    like: rate(1),
    dislike: rate(-1),
    daily: days(30).map((d) => ({ day: d, value: dm.get(d) ?? 0 })),
    perEp: new Map(perEp.map((p) => [Number(p.n), Number(p.value)])),
  };
}
