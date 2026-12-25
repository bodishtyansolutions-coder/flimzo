"use server";
import { revalidatePath } from "next/cache";
import { and, asc, eq, gt, inArray, isNotNull, sql } from "drizzle-orm";
import { getDb, schema as s } from "./db";
import { getViewer } from "./session";
import { notifyNewEpisode, notifyRelease } from "./notify";
import { runReleases } from "./catalog";
import { uid } from "./utils";
import type { CastMember } from "./db/schema";
import { languageName, normalizeLang, type SubtitleTrack } from "./languages";

type R<T = object> = ({ ok: true } & T) | { ok: false; error: string };
const STATUSES = ["draft", "scheduled", "coming_soon", "published", "archived"] as const;
export type SeriesStatus = (typeof STATUSES)[number];

async function admin() {
  const v = await getViewer();
  if (!v || v.role !== "admin") throw new Error("Only admins can change content");
  return v;
}
async function log(seriesId: string | null, action: string, detail = "") {
  const v = await getViewer();
  const db = await getDb();
  await db.insert(s.contentLog).values({ seriesId, userId: v?.id ?? null, userName: v?.name ?? null, action, detail: detail.slice(0, 300) });
}
function refresh(id?: string) {
  revalidatePath("/", "layout");
  if (id) revalidatePath(`/admin/studio/${id}`);
}
const slugify = (t: string) => t.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
const wrap = async <T,>(f: () => Promise<R<T>>): Promise<R<T>> => {
  try {
    return await f();
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
};

/* ───────── Series ───────── */

export async function createSeries(title: string): Promise<R<{ id: string }>> {
  return wrap<{ id: string }>(async () => {
    await admin();
    const t = title.trim() || "Untitled series";
    const db = await getDb();
    let slug = slugify(t) || "series";
    const [taken] = await db.select({ id: s.series.id }).from(s.series).where(eq(s.series.slug, slug));
    if (taken) slug = `${slug}-${Date.now().toString(36).slice(-4)}`;
    const id = uid("ser");
    await db.insert(s.series).values({ id, slug, title: t, poster: "", backdrop: "", status: "draft", accent: "#0057ff" });
    await log(id, "created", t);
    refresh();
    return { ok: true, id };
  });
}

export type SeriesDetails = {
  title: string;
  slug: string;
  tagline: string;
  synopsis: string;
  genres: string[];
  tags: string[];
  cast: CastMember[];
  maturity: string;
  language: string;
  freeEpisodes: number;
  coinPrice: number;
  accent: string;
  seoTitle: string;
  seoDescription: string;
};

export async function saveDetails(id: string, d: SeriesDetails): Promise<R> {
  return wrap(async () => {
    await admin();
    if (!d.title.trim()) return { ok: false, error: "The series needs a title" };
    const slug = slugify(d.slug || d.title);
    if (!slug) return { ok: false, error: "The web address can only use letters and numbers" };
    const db = await getDb();
    const [clash] = await db.select({ id: s.series.id }).from(s.series).where(eq(s.series.slug, slug));
    if (clash && clash.id !== id) return { ok: false, error: `Another series already uses /series/${slug}` };
    await db
      .update(s.series)
      .set({
        title: d.title.trim().slice(0, 120),
        slug,
        tagline: d.tagline.trim().slice(0, 160),
        synopsis: d.synopsis.trim().slice(0, 3000),
        genres: [...new Set(d.genres.map((g) => g.trim()).filter(Boolean))].slice(0, 6),
        tags: [...new Set(d.tags.map((g) => g.trim()).filter(Boolean))].slice(0, 10),
        cast: d.cast.filter((c) => c.name.trim()).slice(0, 30).map((c) => ({ name: c.name.trim(), role: c.role.trim() })),
        maturity: ["7+", "13+", "16+", "18+"].includes(d.maturity) ? d.maturity : "13+",
        language: d.language.trim() || "English",
        freeEpisodes: Math.max(0, Math.min(100, Math.round(d.freeEpisodes))),
        coinPrice: Math.max(0, Math.min(10000, Math.round(d.coinPrice))),
        accent: /^#[0-9a-f]{6}$/i.test(d.accent) ? d.accent : "#0057ff",
        seoTitle: d.seoTitle.trim() || null,
        seoDescription: d.seoDescription.trim() || null,
        updatedAt: new Date(),
      })
      .where(eq(s.series.id, id));
    await log(id, "details", "Updated details");
    refresh(id);
    return { ok: true };
  });
}

const ART = ["poster", "backdrop", "logo", "trailerUrl"] as const;
export async function saveArtwork(id: string, field: (typeof ART)[number], url: string): Promise<R> {
  return wrap(async () => {
    await admin();
    if (!ART.includes(field)) return { ok: false, error: "Unknown field" };
    const u = url.trim();
    if (u && !/^(https?:\/\/|\/media\/)/.test(u)) return { ok: false, error: "Use an uploaded file or a full https:// link" };
    const db = await getDb();
    const value = field === "poster" || field === "backdrop" ? u : u || null;
    await db.update(s.series).set({ [field]: value, updatedAt: new Date() }).where(eq(s.series.id, id));
    await log(id, "artwork", `${field} ${u ? "updated" : "removed"}`);
    refresh(id);
    return { ok: true };
  });
}

export async function setRelease(id: string, status: SeriesStatus, releaseAt: string | null): Promise<R<{ note?: string }>> {
  return wrap<{ note?: string }>(async () => {
    await admin();
    if (!STATUSES.includes(status)) return { ok: false, error: "Unknown status" };
    const at = releaseAt ? new Date(releaseAt) : null;
    if (at && isNaN(+at)) return { ok: false, error: "That date isn't valid" };
    if (status === "scheduled" && (!at || +at < Date.now())) return { ok: false, error: "Pick a future date and time to schedule the release" };
    const db = await getDb();
    const [prev] = await db.select().from(s.series).where(eq(s.series.id, id));
    if (!prev) return { ok: false, error: "Series not found" };
    const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(s.episode).where(and(eq(s.episode.seriesId, id), eq(s.episode.status, "published")));
    if (status === "published") {
      if (!Number(n)) return { ok: false, error: "Add at least one published episode before going live" };
      if (!prev.poster || !prev.backdrop) return { ok: false, error: "Add a poster and a wide image before going live" };
    }
    if (status === "coming_soon" && !prev.poster) return { ok: false, error: "Add a poster so the Coming Soon card has art" };
    await db
      .update(s.series)
      .set({ status, releaseAt: at ?? (status === "published" ? new Date() : prev.releaseAt), ...(status !== "published" ? { heroOrder: null, featured: false, top10Pin: null } : {}), updatedAt: new Date() })
      .where(eq(s.series.id, id));
    if (status === "published") await db.update(s.episode).set({ notified: true }).where(eq(s.episode.seriesId, id));
    await log(id, "status", `${prev.status} → ${status}${at ? ` (${at.toISOString()})` : ""}`);
    let note: string | undefined;
    if (prev.status !== "published" && status === "published") {
      await notifyRelease(id);
      note = "Live now. Everyone who saved it or asked for a reminder got a notification.";
    }
    if (status === "coming_soon" && at && +at <= Date.now()) note = "The date has passed, so it goes live as soon as it has a published episode.";
    await runReleases(true);
    refresh(id);
    return { ok: true, note };
  });
}

export async function setPlacement(id: string, p: { hero: boolean; top10Pin: number | null; boost: number; collections: string[] }): Promise<R> {
  return wrap(async () => {
    await admin();
    const db = await getDb();
    const [x] = await db.select().from(s.series).where(eq(s.series.id, id));
    if (!x) return { ok: false, error: "Series not found" };
    if ((p.hero || p.top10Pin) && x.status !== "published") return { ok: false, error: "Only live series can go in the hero or Top 10" };
    let heroOrder = x.heroOrder;
    if (p.hero && heroOrder == null) {
      const [{ m }] = await db.select({ m: sql<number>`coalesce(max(${s.series.heroOrder}),0)::int` }).from(s.series);
      heroOrder = Number(m) + 1;
    }
    if (!p.hero) heroOrder = null;
    const pin = p.top10Pin && p.top10Pin >= 1 && p.top10Pin <= 10 ? Math.round(p.top10Pin) : null;
    if (pin) await db.update(s.series).set({ top10Pin: null }).where(and(eq(s.series.top10Pin, pin)));
    await db
      .update(s.series)
      .set({ heroOrder, featured: heroOrder != null, top10Pin: pin, boost: Math.max(0, Math.min(100, Math.round(p.boost))), updatedAt: new Date() })
      .where(eq(s.series.id, id));
    // collections membership
    const current = await db.select().from(s.collectionItem).where(eq(s.collectionItem.seriesId, id));
    const have = new Set(current.map((c) => c.collectionId));
    const want = new Set(p.collections);
    const remove = [...have].filter((c) => !want.has(c));
    if (remove.length) await db.delete(s.collectionItem).where(and(eq(s.collectionItem.seriesId, id), inArray(s.collectionItem.collectionId, remove)));
    for (const c of want)
      if (!have.has(c)) {
        const [{ m }] = await db.select({ m: sql<number>`coalesce(max(${s.collectionItem.position}),-1)::int` }).from(s.collectionItem).where(eq(s.collectionItem.collectionId, c));
        await db.insert(s.collectionItem).values({ collectionId: c, seriesId: id, position: Number(m) + 1 }).onConflictDoNothing();
      }
    await normalizeHero();
    await log(id, "placement", `hero ${heroOrder ?? "off"}, top10 ${pin ?? "auto"}, boost ${p.boost}, rows ${p.collections.length}`);
    refresh(id);
    return { ok: true };
  });
}

async function normalizeHero() {
  const db = await getDb();
  const rows = await db.select({ id: s.series.id }).from(s.series).where(isNotNull(s.series.heroOrder)).orderBy(asc(s.series.heroOrder));
  for (let i = 0; i < rows.length; i++) await db.update(s.series).set({ heroOrder: i + 1, featured: true }).where(eq(s.series.id, rows[i].id));
}

export async function moveHero(id: string, dir: -1 | 1): Promise<R> {
  return wrap(async () => {
    await admin();
    await normalizeHero();
    const db = await getDb();
    const rows = await db.select({ id: s.series.id, o: s.series.heroOrder }).from(s.series).where(isNotNull(s.series.heroOrder)).orderBy(asc(s.series.heroOrder));
    const i = rows.findIndex((r) => r.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= rows.length) return { ok: true };
    await db.update(s.series).set({ heroOrder: j + 1 }).where(eq(s.series.id, rows[i].id));
    await db.update(s.series).set({ heroOrder: i + 1 }).where(eq(s.series.id, rows[j].id));
    await log(id, "placement", `hero moved to slot ${j + 1}`);
    refresh();
    return { ok: true };
  });
}

export async function duplicateSeries(id: string): Promise<R<{ id: string }>> {
  return wrap<{ id: string }>(async () => {
    await admin();
    const db = await getDb();
    const [x] = await db.select().from(s.series).where(eq(s.series.id, id));
    if (!x) return { ok: false, error: "Series not found" };
    const nid = uid("ser");
    await db.insert(s.series).values({ ...x, id: nid, slug: `${x.slug}-copy-${Date.now().toString(36).slice(-4)}`, title: `${x.title} (copy)`, status: "draft", heroOrder: null, featured: false, top10Pin: null, createdAt: new Date(), updatedAt: new Date() });
    await log(nid, "created", `Duplicated from ${x.title}`);
    refresh();
    return { ok: true, id: nid };
  });
}

export async function deleteSeries(id: string, confirmTitle: string): Promise<R> {
  return wrap(async () => {
    await admin();
    const db = await getDb();
    const [x] = await db.select().from(s.series).where(eq(s.series.id, id));
    if (!x) return { ok: true };
    if (confirmTitle.trim() !== x.title) return { ok: false, error: "Type the exact title to delete it" };
    await db.delete(s.series).where(eq(s.series.id, id));
    await log(null, "deleted", `${x.title} (${x.slug})`);
    await normalizeHero();
    refresh();
    return { ok: true };
  });
}

/* ───────── Episodes ───────── */

export type EpisodeInput = { title: string; videoUrl: string; durationSec: number; thumbnail?: string; synopsis?: string; subtitles?: SubtitleTrack[]; status: "draft" | "published"; releaseAt?: string | null; number?: number };

/** One file per language, with a proper language tag and link. Throws a message the team can read. */
function cleanSubtitles(list: SubtitleTrack[]): SubtitleTrack[] {
  const out: SubtitleTrack[] = [];
  for (const t of list) {
    const lang = normalizeLang(t.lang);
    const url = t.url.trim();
    if (!lang) throw new Error("Pick a language for every subtitle file");
    if (!/^(https?:\/\/|\/media\/)/.test(url)) throw new Error(`The ${languageName(lang, true)} subtitles need an uploaded file or a full https:// link`);
    if (out.some((x) => x.lang === lang)) throw new Error(`${languageName(lang, true)} is in the subtitles twice`);
    out.push({ lang, url });
  }
  return out;
}

export async function addEpisodes(seriesId: string, list: EpisodeInput[]): Promise<R<{ added: number }>> {
  return wrap<{ added: number }>(async () => {
    await admin();
    if (!list.length) return { ok: false, error: "Nothing to add" };
    const db = await getDb();
    const [x] = await db.select().from(s.series).where(eq(s.series.id, seriesId));
    if (!x) return { ok: false, error: "Series not found" };
    const [{ n }] = await db.select({ n: sql<number>`coalesce(max(${s.episode.number}),0)::int` }).from(s.episode).where(eq(s.episode.seriesId, seriesId));
    let next = Number(n) + 1;
    const rows = [];
    for (const e of list) {
      if (!/^(https?:\/\/|\/media\/)/.test(e.videoUrl.trim())) return { ok: false, error: `Episode "${e.title || next}" needs a video` };
      const number = e.number && e.number > 0 ? e.number : next;
      next = Math.max(next, number) + 1;
      const at = e.releaseAt ? new Date(e.releaseAt) : null;
      const liveNow = e.status === "published" && (!at || +at <= Date.now());
      rows.push({
        id: uid("ep"),
        seriesId,
        number,
        title: e.title.trim() || `Episode ${number}`,
        durationSec: Math.max(1, Math.round(e.durationSec || 90)),
        videoUrl: e.videoUrl.trim(),
        thumbnail: e.thumbnail?.trim() || null,
        synopsis: e.synopsis?.trim() ?? "",
        subtitles: cleanSubtitles(e.subtitles ?? []),
        status: e.status,
        releaseAt: at,
        notified: liveNow ? x.status !== "published" : false,
      });
    }
    // numbers must be unique inside a series
    const existing = new Set((await db.select({ n: s.episode.number }).from(s.episode).where(eq(s.episode.seriesId, seriesId))).map((r) => r.n));
    const clash = rows.find((r) => existing.has(r.number));
    if (clash) return { ok: false, error: `Episode ${clash.number} already exists` };
    await db.insert(s.episode).values(rows);
    await log(seriesId, "episodes", `Added ${rows.length} episode${rows.length > 1 ? "s" : ""}`);
    // live series: tell viewers right away about episodes that are out now
    if (x.status === "published") {
      const now = rows.filter((r) => r.status === "published" && !r.notified && (!r.releaseAt || +r.releaseAt <= Date.now()));
      if (now.length) {
        await db.update(s.episode).set({ notified: true }).where(inArray(s.episode.id, now.map((r) => r.id)));
        await notifyNewEpisode(seriesId, Math.min(...now.map((r) => r.number)));
      }
    }
    refresh(seriesId);
    return { ok: true, added: rows.length };
  });
}

export async function updateEpisode(id: string, e: Partial<EpisodeInput>): Promise<R> {
  return wrap(async () => {
    await admin();
    const db = await getDb();
    const [cur] = await db.select().from(s.episode).where(eq(s.episode.id, id));
    if (!cur) return { ok: false, error: "Episode not found" };
    if (e.number && e.number !== cur.number) {
      const [clash] = await db.select({ id: s.episode.id }).from(s.episode).where(and(eq(s.episode.seriesId, cur.seriesId), eq(s.episode.number, e.number)));
      if (clash) return { ok: false, error: `Episode ${e.number} already exists` };
    }
    if (e.videoUrl !== undefined && e.videoUrl.trim() !== cur.videoUrl && !/^(https?:\/\/|\/media\/)/.test(e.videoUrl.trim())) return { ok: false, error: "The episode needs a video" };
    const at = e.releaseAt === undefined ? cur.releaseAt : e.releaseAt ? new Date(e.releaseAt) : null;
    const becomesFuture = at && +at > Date.now();
    await db
      .update(s.episode)
      .set({
        ...(e.title !== undefined ? { title: e.title.trim() || `Episode ${cur.number}` } : {}),
        ...(e.number ? { number: Math.round(e.number) } : {}),
        ...(e.videoUrl !== undefined ? { videoUrl: e.videoUrl.trim() } : {}),
        ...(e.durationSec ? { durationSec: Math.max(1, Math.round(e.durationSec)) } : {}),
        ...(e.thumbnail !== undefined ? { thumbnail: e.thumbnail.trim() || null } : {}),
        ...(e.synopsis !== undefined ? { synopsis: e.synopsis.trim() } : {}),
        ...(e.subtitles ? { subtitles: cleanSubtitles(e.subtitles) } : {}),
        ...(e.status ? { status: e.status } : {}),
        releaseAt: at,
        ...(becomesFuture || (e.status === "published" && cur.status === "draft") ? { notified: false } : {}),
      })
      .where(eq(s.episode.id, id));
    await log(cur.seriesId, "episodes", `Edited episode ${cur.number}`);
    await runReleases(true);
    refresh(cur.seriesId);
    return { ok: true };
  });
}

export async function deleteEpisodes(ids: string[]): Promise<R> {
  return wrap(async () => {
    await admin();
    if (!ids.length) return { ok: true };
    const db = await getDb();
    const rows = await db.select({ seriesId: s.episode.seriesId, number: s.episode.number }).from(s.episode).where(inArray(s.episode.id, ids));
    await db.delete(s.episode).where(inArray(s.episode.id, ids));
    if (rows[0]) await log(rows[0].seriesId, "episodes", `Deleted episode${rows.length > 1 ? "s" : ""} ${rows.map((r) => r.number).join(", ")}`);
    refresh(rows[0]?.seriesId);
    return { ok: true };
  });
}

/** Closes gaps so episodes run 1, 2, 3... in their current order. */
export async function renumberEpisodes(seriesId: string): Promise<R> {
  return wrap(async () => {
    await admin();
    const db = await getDb();
    const rows = await db.select({ id: s.episode.id }).from(s.episode).where(eq(s.episode.seriesId, seriesId)).orderBy(asc(s.episode.number));
    for (let i = 0; i < rows.length; i++) await db.update(s.episode).set({ number: 100000 + i }).where(eq(s.episode.id, rows[i].id));
    for (let i = 0; i < rows.length; i++) await db.update(s.episode).set({ number: i + 1 }).where(eq(s.episode.id, rows[i].id));
    await log(seriesId, "episodes", "Renumbered episodes");
    refresh(seriesId);
    return { ok: true };
  });
}

/** Drip release: from episode N on, release `perDay` episodes a day starting at `start`. */
export async function scheduleDrip(seriesId: string, fromNumber: number, start: string, perDay: number): Promise<R<{ scheduled: number }>> {
  return wrap<{ scheduled: number }>(async () => {
    await admin();
    const at = new Date(start);
    if (isNaN(+at)) return { ok: false, error: "Pick a start date" };
    const per = Math.max(1, Math.min(50, Math.round(perDay)));
    const db = await getDb();
    const rows = await db.select({ id: s.episode.id }).from(s.episode).where(and(eq(s.episode.seriesId, seriesId), gt(s.episode.number, fromNumber - 1))).orderBy(asc(s.episode.number));
    for (let i = 0; i < rows.length; i++) {
      const when = new Date(+at + Math.floor(i / per) * 86400000);
      await db.update(s.episode).set({ releaseAt: when, status: "published", notified: +when <= Date.now() }).where(eq(s.episode.id, rows[i].id));
    }
    await log(seriesId, "episodes", `Scheduled ${rows.length} episodes from ${fromNumber}, ${per} a day from ${at.toISOString().slice(0, 10)}`);
    refresh(seriesId);
    return { ok: true, scheduled: rows.length };
  });
}

/* ───────── Rows (collections) ───────── */

export async function saveCollection(c: { id?: string; title: string; placement: string; visible: boolean }): Promise<R<{ id: string }>> {
  return wrap<{ id: string }>(async () => {
    await admin();
    if (!c.title.trim()) return { ok: false, error: "Give the row a title" };
    const placement = ["both", "guests", "members"].includes(c.placement) ? c.placement : "both";
    const db = await getDb();
    if (c.id) {
      await db.update(s.collection).set({ title: c.title.trim().slice(0, 60), placement, visible: c.visible }).where(eq(s.collection.id, c.id));
      await log(null, "rows", `Edited row ${c.title}`);
      refresh();
      return { ok: true, id: c.id };
    }
    const [{ m }] = await db.select({ m: sql<number>`coalesce(max(${s.collection.position}),0)::int` }).from(s.collection);
    const id = uid("col");
    await db.insert(s.collection).values({ id, title: c.title.trim().slice(0, 60), placement, visible: c.visible, position: Number(m) + 1 });
    await log(null, "rows", `Created row ${c.title}`);
    refresh();
    return { ok: true, id };
  });
}

export async function deleteCollection(id: string): Promise<R> {
  return wrap(async () => {
    await admin();
    const db = await getDb();
    await db.delete(s.collection).where(eq(s.collection.id, id));
    await log(null, "rows", "Deleted a row");
    refresh();
    return { ok: true };
  });
}

export async function moveCollection(id: string, dir: -1 | 1): Promise<R> {
  return wrap(async () => {
    await admin();
    const db = await getDb();
    const rows = await db.select({ id: s.collection.id }).from(s.collection).orderBy(asc(s.collection.position));
    const i = rows.findIndex((r) => r.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= rows.length) return { ok: true };
    [rows[i], rows[j]] = [rows[j], rows[i]];
    for (let k = 0; k < rows.length; k++) await db.update(s.collection).set({ position: k + 1 }).where(eq(s.collection.id, rows[k].id));
    refresh();
    return { ok: true };
  });
}

export async function setCollectionItems(id: string, seriesIds: string[]): Promise<R> {
  return wrap(async () => {
    await admin();
    const db = await getDb();
    await db.delete(s.collectionItem).where(eq(s.collectionItem.collectionId, id));
    const uniq = [...new Set(seriesIds)];
    if (uniq.length) await db.insert(s.collectionItem).values(uniq.map((sid, i) => ({ collectionId: id, seriesId: sid, position: i })));
    await log(null, "rows", `Set ${uniq.length} titles in a row`);
    refresh();
    return { ok: true };
  });
}
