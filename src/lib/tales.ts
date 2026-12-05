import "server-only";
import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { getDb, schema as s } from "./db";
import { PUBLIC_STATUSES, readMinutes, type TaleCard } from "./tales-meta";

export async function getTaleSettings() {
  const db = await getDb();
  const [row] = await db.select().from(s.taleSettings).where(eq(s.taleSettings.id, "default"));
  if (row) return row;
  await db.insert(s.taleSettings).values({ id: "default" }).onConflictDoNothing();
  return (await db.select().from(s.taleSettings).where(eq(s.taleSettings.id, "default")))[0];
}

const RESERVED = new Set(["me", "new", "admin", "edit", "settings", "flimza", "flimzo", "support", "help", "stories", "terms"]);
const clean = (t: string) => t.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "").slice(0, 20);

export function handleIssue(h: string) {
  if (!/^[a-z0-9_]{3,20}$/.test(h)) return "Use 3 to 20 letters, numbers or underscores.";
  if (RESERVED.has(h)) return "That name is reserved.";
  return null;
}

/** The viewer's profile, made on first use from their name. */
export async function ensureProfile(userId: string) {
  const db = await getDb();
  const [p] = await db.select().from(s.profile).where(eq(s.profile.userId, userId));
  if (p) return p;
  const [u] = await db.select({ name: s.user.name }).from(s.user).where(eq(s.user.id, userId));
  const base = clean(u?.name ?? "") || "storyteller";
  for (let i = 0; i < 50; i++) {
    const handle = (i ? `${base.slice(0, 16)}${Math.floor(Math.random() * 9000 + 1000)}` : base.length >= 3 ? base : `${base}fan`).slice(0, 20);
    if (RESERVED.has(handle)) continue;
    const made = await db.insert(s.profile).values({ userId, handle }).onConflictDoNothing().returning();
    if (made.length) return made[0];
    const [again] = await db.select().from(s.profile).where(eq(s.profile.userId, userId));
    if (again) return again;
  }
  throw new Error("Could not create a profile");
}

export async function profileByHandle(handle: string) {
  const db = await getDb();
  const [row] = await db
    .select({ p: s.profile, name: s.user.name, image: s.user.image, createdAt: s.user.createdAt, banned: s.user.banned })
    .from(s.profile)
    .innerJoin(s.user, eq(s.user.id, s.profile.userId))
    .where(eq(s.profile.handle, handle.toLowerCase()));
  if (!row || row.banned) return null;
  const [pr] = await db.select({ avatar: s.prefs.avatar }).from(s.prefs).where(eq(s.prefs.userId, row.p.userId));
  return { ...row, avatar: pr?.avatar ?? "blue" };
}

export function slugFor(title: string, id: string) {
  const base = title.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "story";
  return `${base}-${id.slice(-5)}`;
}

/** Things a moderator should look at before a story goes public. */
export function autoFlags(t: { title: string; hook: string; body: string }) {
  const text = `${t.title}\n${t.hook}\n${t.body}`;
  const f: string[] = [];
  if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(text)) f.push("Contains an email address");
  if (/(\+?\d[\d\s().-]{7,}\d)/.test(text)) f.push("Contains a phone number");
  if (/https?:\/\/|www\./i.test(text)) f.push("Contains a link");
  if (/\b\d{1,5}\s+\w+(\s\w+)?\s+(street|st|avenue|ave|road|rd|blvd|lane|ln|drive|dr)\b/i.test(text)) f.push("Looks like a street address");
  if (/\b[A-Z][a-z]+ [A-Z][a-z]{2,}\b/.test(t.body.replace(/(^|[.!?]\s+)[A-Z][a-z]+ /g, "$1"))) f.push("May name a real person (check full names)");
  if (t.body.trim().split(/\s+/).length < 120) f.push("Very short");
  return f;
}

type Row = typeof s.tale.$inferSelect;

/** Counts and author for a list of stories, shaped for cards. */
export async function toCards(rows: Row[]): Promise<TaleCard[]> {
  if (!rows.length) return [];
  const db = await getDb();
  const ids = rows.map((r) => r.id);
  const [votes, comments, saves, authors, series] = await Promise.all([
    db.select({ id: s.taleUpvote.taleId, n: sql<number>`count(*)::int` }).from(s.taleUpvote).where(inArray(s.taleUpvote.taleId, ids)).groupBy(s.taleUpvote.taleId),
    db.select({ id: s.taleComment.taleId, n: sql<number>`count(*)::int` }).from(s.taleComment).where(and(inArray(s.taleComment.taleId, ids), eq(s.taleComment.hidden, false))).groupBy(s.taleComment.taleId),
    db.select({ id: s.taleSave.taleId, n: sql<number>`count(*)::int` }).from(s.taleSave).where(inArray(s.taleSave.taleId, ids)).groupBy(s.taleSave.taleId),
    db
      .select({ id: s.user.id, name: s.user.name, handle: s.profile.handle, avatar: s.prefs.avatar })
      .from(s.user)
      .leftJoin(s.profile, eq(s.profile.userId, s.user.id))
      .leftJoin(s.prefs, eq(s.prefs.userId, s.user.id))
      .where(inArray(s.user.id, [...new Set(rows.map((r) => r.userId))])),
    db.select({ id: s.series.id, slug: s.series.slug, title: s.series.title, status: s.series.status }).from(s.series).where(inArray(s.series.id, rows.map((r) => r.seriesId).filter(Boolean) as string[])),
  ]);
  const m = (xs: { id: string; n: number }[]) => new Map(xs.map((x) => [x.id, Number(x.n)]));
  const v = m(votes), c = m(comments), sv = m(saves);
  const a = new Map(authors.map((x) => [x.id, x]));
  const se = new Map(series.map((x) => [x.id, x]));
  return rows.map((r) => {
    const au = a.get(r.userId);
    const anon = r.anonymous;
    const sr = r.seriesId ? se.get(r.seriesId) : null;
    return {
      id: r.id,
      slug: r.slug,
      title: r.title,
      hook: r.hook,
      themes: r.themes,
      author: { name: anon ? "Anonymous" : r.penName || au?.name || "Storyteller", handle: anon ? null : au?.handle ?? null, avatar: anon ? "graphite" : au?.avatar ?? "blue" },
      minutes: readMinutes(r.body),
      votes: v.get(r.id) ?? 0,
      comments: c.get(r.id) ?? 0,
      saves: sv.get(r.id) ?? 0,
      status: r.status,
      featured: r.featured,
      publishedAt: r.publishedAt?.toISOString() ?? null,
      series: sr && sr.status === "published" ? { slug: sr.slug, title: sr.title } : null,
    };
  });
}

/**
 * Trending: votes, saves, comments and full reads from the last 7 days, cooled by age.
 * Votes from accounts younger than 3 days count half, so new throwaway accounts can't push a story up.
 */
async function trendScores(ids: string[]) {
  if (!ids.length) return new Map<string, number>();
  const db = await getDb();
  const since = new Date(Date.now() - 7 * 86400000);
  const young = new Date(Date.now() - 3 * 86400000);
  const [votes, saves, comments, reads] = await Promise.all([
    db
      .select({ id: s.taleUpvote.taleId, n: sql<number>`sum(case when ${s.user.createdAt} > ${young.toISOString()}::timestamp then 0.5 else 1 end)::float` })
      .from(s.taleUpvote)
      .innerJoin(s.user, eq(s.user.id, s.taleUpvote.userId))
      .where(and(inArray(s.taleUpvote.taleId, ids), gte(s.taleUpvote.createdAt, since)))
      .groupBy(s.taleUpvote.taleId),
    db.select({ id: s.taleSave.taleId, n: sql<number>`count(*)::float` }).from(s.taleSave).where(and(inArray(s.taleSave.taleId, ids), gte(s.taleSave.createdAt, since))).groupBy(s.taleSave.taleId),
    db.select({ id: s.taleComment.taleId, n: sql<number>`count(*)::float` }).from(s.taleComment).where(and(inArray(s.taleComment.taleId, ids), gte(s.taleComment.createdAt, since), eq(s.taleComment.hidden, false))).groupBy(s.taleComment.taleId),
    db.select({ id: s.taleRead.taleId, n: sql<number>`sum(case when ${s.taleRead.depth} >= 90 then 1 else 0.2 end)::float` }).from(s.taleRead).where(and(inArray(s.taleRead.taleId, ids), gte(s.taleRead.day, since.toISOString().slice(0, 10)))).groupBy(s.taleRead.taleId),
  ]);
  const score = new Map<string, number>();
  const add = (xs: { id: string; n: number }[], w: number) => xs.forEach((x) => score.set(x.id, (score.get(x.id) ?? 0) + Number(x.n) * w));
  add(votes, 3);
  add(saves, 4);
  add(comments, 2);
  add(reads, 1.5);
  return score;
}

export async function listTales(opts: { tab?: string; theme?: string; q?: string; limit?: number } = {}) {
  const db = await getDb();
  const where = [inArray(s.tale.status, opts.tab === "picked" ? ["picked", "production", "released"] : PUBLIC_STATUSES)];
  if (opts.theme) where.push(sql`${s.tale.themes} @> ${JSON.stringify([opts.theme])}::jsonb`);
  if (opts.q) where.push(sql`(${s.tale.title} ilike ${"%" + opts.q + "%"} or ${s.tale.hook} ilike ${"%" + opts.q + "%"})`);
  const rows = await db.select().from(s.tale).where(and(...where)).orderBy(desc(s.tale.publishedAt)).limit(300);
  const cards = await toCards(rows);
  if (opts.tab === "top") cards.sort((a, b) => b.votes - a.votes);
  else if (opts.tab !== "new" && opts.tab !== "picked") {
    const sc = await trendScores(cards.map((c) => c.id));
    const age = (c: TaleCard) => (Date.now() - Date.parse(c.publishedAt ?? new Date().toISOString())) / 3600000;
    const val = (c: TaleCard) => ((sc.get(c.id) ?? 0) + (c.featured ? 25 : 0) + 1) / Math.pow(age(c) + 2, 0.6);
    cards.sort((a, b) => val(b) - val(a));
  }
  return cards.slice(0, opts.limit ?? 60);
}

export async function taleBySlug(slug: string) {
  const db = await getDb();
  const [row] = await db.select().from(s.tale).where(eq(s.tale.slug, slug));
  return row ?? null;
}

export async function weekCount() {
  const db = await getDb();
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(s.tale).where(and(inArray(s.tale.status, PUBLIC_STATUSES), gte(s.tale.publishedAt, new Date(Date.now() - 7 * 86400000))));
  return Number(n);
}

/** A writer is trusted once two of their stories went public and none was taken down after reports. */
export async function isTrusted(userId: string) {
  const db = await getDb();
  const [{ ok }] = await db.select({ ok: sql<number>`count(*)::int` }).from(s.tale).where(and(eq(s.tale.userId, userId), inArray(s.tale.status, PUBLIC_STATUSES)));
  const [{ bad }] = await db.select({ bad: sql<number>`count(*)::int` }).from(s.tale).where(and(eq(s.tale.userId, userId), inArray(s.tale.status, ["hidden", "rejected"])));
  return Number(ok) >= 2 && Number(bad) === 0;
}

export async function taleEarnings(userId: string) {
  const db = await getDb();
  const rows = await db.select().from(s.taleEarning).where(eq(s.taleEarning.userId, userId)).orderBy(desc(s.taleEarning.createdAt));
  const sum = (st?: string) => rows.filter((r) => !st || r.status === st).reduce((a, r) => a + r.amountCents, 0);
  return { rows, total: sum(), pending: sum("pending"), paid: sum("paid") };
}
