import "server-only";
import { and, asc, desc, eq, gte, ilike, inArray, or, sql } from "drizzle-orm";
import { getDb, schema as s } from "./db";

export type Series = typeof s.series.$inferSelect;
export type Episode = typeof s.episode.$inferSelect;
export type SeriesCard = Series & { episodeCount: number; views: number; match?: number };

/** Episodes viewers can see: published and already released. */
export const releasedEp = () => and(eq(s.episode.status, "published"), or(sql`${s.episode.releaseAt} is null`, sql`${s.episode.releaseAt} <= now()`));

let lastRun = 0;
/** Publishes scheduled series and episodes whose time has come, and tells viewers. Cheap, runs at most once a minute. */
export async function runReleases(force = false) {
  if (!force && Date.now() - lastRun < 60_000) return;
  lastRun = Date.now();
  const db = await getDb();
  const { notifyNewEpisode, notifyRelease } = await import("./notify");
  const due = await db
    .select({ id: s.series.id, title: s.series.title })
    .from(s.series)
    .where(and(inArray(s.series.status, ["scheduled", "coming_soon"]), sql`${s.series.releaseAt} <= now()`));
  for (const x of due) {
    const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(s.episode).where(and(eq(s.episode.seriesId, x.id), releasedEp()));
    if (Number(n) === 0) continue; // nothing to watch yet: stays Coming soon
    await db.update(s.series).set({ status: "published", updatedAt: new Date() }).where(eq(s.series.id, x.id));
    await db.update(s.episode).set({ notified: true }).where(eq(s.episode.seriesId, x.id));
    await db.insert(s.contentLog).values({ seriesId: x.id, action: "released", detail: "Released automatically at its scheduled time" });
    await notifyRelease(x.id);
  }
  const eps = await db
    .select({ id: s.episode.id, seriesId: s.episode.seriesId, number: s.episode.number })
    .from(s.episode)
    .innerJoin(s.series, eq(s.series.id, s.episode.seriesId))
    .where(and(eq(s.episode.notified, false), releasedEp(), eq(s.series.status, "published")));
  const first = new Map<string, number>();
  for (const e of eps) first.set(e.seriesId, Math.min(first.get(e.seriesId) ?? 1e9, e.number));
  if (eps.length) await db.update(s.episode).set({ notified: true }).where(inArray(s.episode.id, eps.map((e) => e.id)));
  for (const [sid, num] of first) await notifyNewEpisode(sid, num);
}

async function withCounts(rows: Series[]): Promise<SeriesCard[]> {
  if (!rows.length) return [];
  const db = await getDb();
  const ids = rows.map((r) => r.id);
  const counts = await db
    .select({ seriesId: s.episode.seriesId, n: sql<number>`count(*)::int` })
    .from(s.episode)
    .where(and(inArray(s.episode.seriesId, ids), releasedEp()))
    .groupBy(s.episode.seriesId);
  const views = await db
    .select({ seriesId: sql<string>`${s.event.props}->>'seriesId'`, n: sql<number>`count(*)::int` })
    .from(s.event)
    .where(and(eq(s.event.name, "episode_started"), inArray(sql`${s.event.props}->>'seriesId'`, ids)))
    .groupBy(sql`${s.event.props}->>'seriesId'`);
  const c = new Map(counts.map((x) => [x.seriesId, Number(x.n)]));
  const v = new Map(views.map((x) => [x.seriesId, Number(x.n)]));
  return rows.map((r) => ({ ...r, episodeCount: c.get(r.id) ?? 0, views: v.get(r.id) ?? 0 }));
}

export async function listSeries(opts: { q?: string; genre?: string; includeSoon?: boolean; sort?: "new" | "popular" | "az" } = {}) {
  await runReleases();
  const db = await getDb();
  const where = [];
  if (!opts.includeSoon) where.push(eq(s.series.status, "published"));
  else where.push(inArray(s.series.status, ["published", "coming_soon"]));
  if (opts.q) where.push(or(ilike(s.series.title, `%${opts.q}%`), ilike(s.series.synopsis, `%${opts.q}%`), sql`${s.series.genres}::text ilike ${"%" + opts.q + "%"}`, sql`${s.series.tags}::text ilike ${"%" + opts.q + "%"}`, sql`${s.series.cast}::text ilike ${"%" + opts.q + "%"}`));
  if (opts.genre) where.push(sql`${s.series.genres} @> ${JSON.stringify([opts.genre])}::jsonb`);
  const rows = await db
    .select()
    .from(s.series)
    .where(and(...where))
    .orderBy(opts.sort === "az" ? asc(s.series.title) : desc(s.series.createdAt));
  const cards = await withCounts(rows);
  if (opts.sort === "popular") cards.sort((a, b) => b.views - a.views);
  return cards;
}

export async function allGenres() {
  const rows = await listSeries();
  const g = new Map<string, number>();
  rows.forEach((r) => r.genres.forEach((x) => g.set(x, (g.get(x) ?? 0) + 1)));
  return [...g.entries()].sort((a, b) => b[1] - a[1]).map(([name]) => name);
}

export async function comingSoon() {
  const db = await getDb();
  const rows = await db.select().from(s.series).where(eq(s.series.status, "coming_soon")).orderBy(asc(s.series.releaseAt));
  return withCounts(rows);
}

/** One series with the episodes viewers can watch. preview = staff view with everything. */
export async function getSeries(slug: string, opts: { preview?: boolean } = {}) {
  await runReleases();
  const db = await getDb();
  const [row] = await db.select().from(s.series).where(eq(s.series.slug, slug));
  if (!row) return null;
  const all = await db.select().from(s.episode).where(eq(s.episode.seriesId, row.id)).orderBy(asc(s.episode.number));
  const now = Date.now();
  const live = (e: Episode) => e.status === "published" && (!e.releaseAt || +e.releaseAt <= now);
  const episodes = opts.preview ? all : all.filter(live);
  const upcoming = all.filter((e) => e.status === "published" && e.releaseAt && +e.releaseAt > now);
  const [card] = await withCounts([row]);
  return { series: card, episodes, upcoming };
}

/** Hero carousel lineup, as arranged in the Theater Suite. */
export function heroLineup(all: SeriesCard[]) {
  const hero = all.filter((x) => x.heroOrder != null).sort((a, b) => a.heroOrder! - b.heroOrder!);
  return hero.length ? hero : all.slice(0, 5);
}

/** Curated rows from the Theater Suite for this audience. */
export async function collectionsFor(audience: "guests" | "members") {
  const db = await getDb();
  const cols = await db.select().from(s.collection).where(and(eq(s.collection.visible, true), inArray(s.collection.placement, ["both", audience]))).orderBy(asc(s.collection.position));
  if (!cols.length) return [];
  const items = await db
    .select({ cid: s.collectionItem.collectionId, pos: s.collectionItem.position, series: s.series })
    .from(s.collectionItem)
    .innerJoin(s.series, eq(s.series.id, s.collectionItem.seriesId))
    .where(and(inArray(s.collectionItem.collectionId, cols.map((c) => c.id)), eq(s.series.status, "published")))
    .orderBy(asc(s.collectionItem.position));
  const cards = await withCounts(items.map((i) => i.series));
  const byId = new Map(cards.map((c) => [c.id, c]));
  return cols.map((c) => ({ id: c.id, title: c.title, series: items.filter((i) => i.cid === c.id).map((i) => byId.get(i.series.id)!).filter(Boolean) })).filter((c) => c.series.length);
}

/** Top 10 by episode starts in the last 7 days; falls back to featured then newest. */
export async function topTen() {
  const db = await getDb();
  const since = new Date(Date.now() - 7 * 86400000);
  const hot = await db
    .select({ seriesId: sql<string>`${s.event.props}->>'seriesId'`, n: sql<number>`count(*)::int` })
    .from(s.event)
    .where(and(eq(s.event.name, "episode_started"), gte(s.event.createdAt, since)))
    .groupBy(sql`${s.event.props}->>'seriesId'`)
    .orderBy(desc(sql`count(*)`))
    .limit(10);
  const all = await listSeries();
  const rank = new Map(hot.map((h, i) => [h.seriesId, i]));
  const organic = all
    .filter((x) => x.top10Pin == null)
    .sort((a, b) => {
      const ra = rank.get(a.id) ?? 100 - a.boost / 10 + (a.heroOrder != null ? 0 : 10);
      const rb = rank.get(b.id) ?? 100 - b.boost / 10 + (b.heroOrder != null ? 0 : 10);
      return ra - rb;
    });
  // pinned titles take their rank, organic ones fill the gaps
  const pinned = all.filter((x) => x.top10Pin != null && x.top10Pin >= 1 && x.top10Pin <= 10).sort((a, b) => a.top10Pin! - b.top10Pin!);
  const out: SeriesCard[] = [];
  for (let r = 1; r <= 10; r++) {
    const p = pinned.find((x) => x.top10Pin === r && !out.includes(x));
    const next = p ?? organic.shift();
    if (next) out.push(next);
  }
  return out;
}

/** Genre affinity per user from watch history, list and ratings. */
async function genreAffinity(userId: string) {
  const db = await getDb();
  const watched = await db
    .select({ genres: s.series.genres, w: sql<number>`count(*)::int` })
    .from(s.progress)
    .innerJoin(s.series, eq(s.series.id, s.progress.seriesId))
    .where(eq(s.progress.userId, userId))
    .groupBy(s.series.id);
  const listed = await db
    .select({ genres: s.series.genres })
    .from(s.myList)
    .innerJoin(s.series, eq(s.series.id, s.myList.seriesId))
    .where(eq(s.myList.userId, userId));
  const rated = await db
    .select({ genres: s.series.genres, value: s.rating.value })
    .from(s.rating)
    .innerJoin(s.series, eq(s.series.id, s.rating.seriesId))
    .where(eq(s.rating.userId, userId));
  const a = new Map<string, number>();
  const add = (gs: string[], w: number) => gs.forEach((g) => a.set(g, (a.get(g) ?? 0) + w));
  watched.forEach((x) => add(x.genres, Math.min(5, Number(x.w))));
  listed.forEach((x) => add(x.genres, 3));
  rated.forEach((x) => add(x.genres, x.value * 3));
  return a;
}

export async function withMatch(userId: string | null, cards: SeriesCard[]) {
  if (!userId) return cards.map((c) => ({ ...c, match: Math.min(99, 80 + (c.id.charCodeAt(5) % 15) + Math.round(c.boost / 25)) }));
  const a = await genreAffinity(userId);
  const max = Math.max(1, ...a.values());
  return cards.map((c) => {
    const score = c.genres.reduce((acc, g) => acc + Math.max(0, a.get(g) ?? 0), 0) / (max * Math.max(1, c.genres.length));
    const base = 72 + (c.id.charCodeAt(5) % 10);
    return { ...c, match: Math.min(99, Math.round(base + score * 26 + c.boost / 20)) };
  });
}

export async function continueWatching(userId: string) {
  const db = await getDb();
  const rows = await db
    .select({
      seriesId: s.progress.seriesId,
      episodeId: s.progress.episodeId,
      number: s.episode.number,
      positionSec: s.progress.positionSec,
      durationSec: s.episode.durationSec,
      completed: s.progress.completed,
      updatedAt: s.progress.updatedAt,
    })
    .from(s.progress)
    .innerJoin(s.episode, eq(s.episode.id, s.progress.episodeId))
    .where(eq(s.progress.userId, userId))
    .orderBy(desc(s.progress.updatedAt))
    .limit(60);
  const seen = new Set<string>();
  const latest = rows.filter((r) => (seen.has(r.seriesId) ? false : (seen.add(r.seriesId), true))).slice(0, 12);
  if (!latest.length) return [];
  const series = await db.select().from(s.series).where(inArray(s.series.id, latest.map((l) => l.seriesId)));
  const counts = await withCounts(series);
  const byId = new Map(counts.map((x) => [x.id, x]));
  return latest
    .map((l) => {
      const ser = byId.get(l.seriesId)!;
      const nextNumber = l.completed ? Math.min(l.number + 1, ser.episodeCount) : l.number;
      return { series: ser, episodeNumber: nextNumber, progress: l.completed ? 0 : Math.min(1, l.positionSec / l.durationSec) };
    })
    .filter((x) => x.series);
}

export async function becauseYouWatched(userId: string) {
  const cw = await continueWatching(userId);
  if (!cw.length) return null;
  const seed = cw[0].series;
  const all = await listSeries();
  const recs = all
    .filter((x) => x.id !== seed.id)
    .map((x) => ({ x, score: x.genres.filter((g) => seed.genres.includes(g)).length }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((r) => r.x)
    .slice(0, 10);
  return recs.length ? { seed, recs } : null;
}

export async function myListSeries(userId: string) {
  const db = await getDb();
  const rows = await db
    .select({ series: s.series })
    .from(s.myList)
    .innerJoin(s.series, eq(s.series.id, s.myList.seriesId))
    .where(eq(s.myList.userId, userId))
    .orderBy(desc(s.myList.createdAt));
  return withCounts(rows.map((r) => r.series));
}

export async function unlockedSeries(userId: string) {
  const db = await getDb();
  const rows = await db
    .selectDistinct({ series: s.series })
    .from(s.unlock)
    .innerJoin(s.episode, eq(s.episode.id, s.unlock.episodeId))
    .innerJoin(s.series, eq(s.series.id, s.episode.seriesId))
    .where(eq(s.unlock.userId, userId));
  return withCounts(rows.map((r) => r.series));
}

export async function viewerState(userId: string | null, seriesId: string) {
  if (!userId) return { inList: false, rating: 0, reminded: false, unlocked: new Set<string>(), progress: new Map<string, { pos: number; done: boolean }>() };
  const db = await getDb();
  const [l] = await db.select().from(s.myList).where(and(eq(s.myList.userId, userId), eq(s.myList.seriesId, seriesId)));
  const [r] = await db.select().from(s.rating).where(and(eq(s.rating.userId, userId), eq(s.rating.seriesId, seriesId)));
  const [rem] = await db.select().from(s.reminder).where(and(eq(s.reminder.userId, userId), eq(s.reminder.seriesId, seriesId)));
  const unlocks = await db
    .select({ id: s.unlock.episodeId })
    .from(s.unlock)
    .innerJoin(s.episode, eq(s.episode.id, s.unlock.episodeId))
    .where(and(eq(s.unlock.userId, userId), eq(s.episode.seriesId, seriesId)));
  const prog = await db.select().from(s.progress).where(and(eq(s.progress.userId, userId), eq(s.progress.seriesId, seriesId)));
  return {
    inList: !!l,
    rating: r?.value ?? 0,
    reminded: !!rem,
    unlocked: new Set(unlocks.map((u) => u.id)),
    progress: new Map(prog.map((p) => [p.episodeId, { pos: p.positionSec, done: p.completed }])),
  };
}

/** Saved or reminded series that got a new episode in the last 3 weeks, newest drop first. */
export async function newFromYourList(userId: string) {
  const db = await getDb();
  const since = new Date(Date.now() - 21 * 86400000);
  const rows = await db
    .select({ seriesId: s.episode.seriesId, latest: sql<Date>`max(${s.episode.createdAt})`, top: sql<number>`max(${s.episode.number})::int` })
    .from(s.episode)
    .where(and(gte(s.episode.createdAt, since), inArray(s.episode.seriesId, db.select({ id: s.myList.seriesId }).from(s.myList).where(eq(s.myList.userId, userId)))))
    .groupBy(s.episode.seriesId);
  if (!rows.length) return [];
  const series = await withCounts(await db.select().from(s.series).where(and(inArray(s.series.id, rows.map((r) => r.seriesId)), eq(s.series.status, "published"))));
  const by = new Map(rows.map((r) => [r.seriesId, r]));
  return series.sort((a, b) => +new Date(by.get(b.id)!.latest) - +new Date(by.get(a.id)!.latest)).map((x) => ({ series: x, newest: by.get(x.id)!.top }));
}

/** Today's check-in state for the header strip on the signed-in home. */
export async function streakInfo(userId: string) {
  const db = await getDb();
  const [last] = await db.select().from(s.checkin).where(eq(s.checkin.userId, userId)).orderBy(desc(s.checkin.day)).limit(1);
  const t = new Date().toISOString().slice(0, 10);
  const y = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const alive = last && (last.day === t || last.day === y);
  return { streak: alive ? last.streak : 0, checkedToday: last?.day === t };
}
