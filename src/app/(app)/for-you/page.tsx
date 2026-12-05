import { Feed } from "@/components/feed/feed";
import { listSeries, withMatch } from "@/lib/catalog";
import { getViewer } from "@/lib/session";
import { getDb, schema as sc } from "@/lib/db";
import { eq } from "drizzle-orm";
import { getPrefs } from "@/lib/prefs";

/** A little randomness so the feed order feels fresh on each visit. */
const jitter = () => Math.random() * 12;

export const metadata = { title: "For You" };

export default async function ForYou() {
  const v = await getViewer();
  const list = await withMatch(v?.id ?? null, await listSeries());
  const db = await getDb();
  const saved = v ? new Set((await db.select({ id: sc.myList.seriesId }).from(sc.myList).where(eq(sc.myList.userId, v.id))).map((r) => r.id)) : new Set<string>();
  const hidden = v ? new Set((await db.select().from(sc.rating).where(eq(sc.rating.userId, v.id))).filter((r) => r.value < 0).map((r) => r.seriesId)) : new Set<string>();
  const prefs = v ? await getPrefs(v.id) : null;
  // personalised order with a little shuffle so it feels fresh
  const items = list
    .filter((x) => !hidden.has(x.id))
    .map((s) => ({ s, k: (s.match ?? 80) + jitter() }))
    .sort((a, b) => b.k - a.k)
    .map(({ s }) => ({ id: s.id, slug: s.slug, title: s.title, tagline: s.tagline, genres: s.genres, poster: s.poster, accent: s.accent, trailerUrl: s.trailerUrl, episodeCount: s.episodeCount, match: s.match, inList: saved.has(s.id) }));
  return <Feed items={items} signedIn={!!v} autoplay={prefs?.autoplayPreviews ?? true} />;
}
