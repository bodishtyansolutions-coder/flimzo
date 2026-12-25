import { notFound } from "next/navigation";
import { and, eq, inArray, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { Player } from "@/components/player/player";
import { getSeries, listSeries, viewerState } from "@/lib/catalog";
import { getViewer } from "@/lib/session";
import { getWallet } from "@/lib/wallet";
import { getDb, schema as s } from "@/lib/db";
import { PRODUCTS } from "@/lib/products";
import { blockedByParental, getPrefs } from "@/lib/prefs";
import { sortTracks, spokenLang } from "@/lib/languages";
import { PinGate } from "@/components/player/pin-gate";

export async function generateMetadata({ params }: { params: Promise<{ slug: string; ep: string }> }) {
  const { slug, ep } = await params;
  const d = await getSeries(slug);
  return d ? { title: `${d.series.title} · Episode ${ep}` } : {};
}

export default async function Watch({ params }: { params: Promise<{ slug: string; ep: string }> }) {
  const { slug, ep } = await params;
  const v = await getViewer();
  const preview = v?.role === "admin" || v?.role === "support";
  const data = await getSeries(slug, { preview });
  if (!data || (data.series.status !== "published" && !preview)) notFound();
  const n = Number(ep);
  if (!data.episodes.some((e) => e.number === n)) notFound();
  const prefs = v ? await getPrefs(v.id) : null;
  if (prefs && blockedByParental(prefs, data.series.maturity, (await cookies()).get("flz_pin")?.value))
    return <PinGate title={data.series.title} rating={data.series.maturity} back={`/series/${slug}`} />;

  const wallet = v ? await getWallet(v.id) : null;
  const st = await viewerState(v?.id ?? null, data.series.id);
  const db = await getDb();
  const ids = data.episodes.map((e) => e.id);
  const [likeRows, commentRows, likedRows] = ids.length
    ? await Promise.all([
        db.select({ id: s.like.episodeId, n: sql<number>`count(*)::int` }).from(s.like).where(inArray(s.like.episodeId, ids)).groupBy(s.like.episodeId),
        db.select({ id: s.comment.episodeId, n: sql<number>`count(*)::int` }).from(s.comment).where(and(inArray(s.comment.episodeId, ids), eq(s.comment.hidden, false))).groupBy(s.comment.episodeId),
        v ? db.select({ id: s.like.episodeId }).from(s.like).where(and(eq(s.like.userId, v.id), inArray(s.like.episodeId, ids))) : Promise.resolve([] as { id: string }[]),
      ])
    : [[], [], []];
  const likes = new Map(likeRows.map((r) => [r.id, Number(r.n)]));
  const comments = new Map(commentRows.map((r) => [r.id, Number(r.n)]));
  const liked = new Set(likedRows.map((r) => r.id));

  // the series that plays after the last episode
  const others = (await listSeries({ sort: "popular" })).filter((x) => x.id !== data.series.id && x.episodeCount > 0);
  const nextSeries = others.find((x) => x.genres.some((g) => data.series.genres.includes(g))) ?? others[0] ?? null;

  const spoken = spokenLang(data.series.language);

  return (
    <Player
      key={data.series.id}
      series={{ id: data.series.id, slug, title: data.series.title, backdrop: data.series.backdrop, poster: data.series.poster, accent: data.series.accent, freeEpisodes: data.series.freeEpisodes, coinPrice: data.series.coinPrice, genres: data.series.genres }}
      episodes={data.episodes.map((e) => {
        const open = e.number <= data.series.freeEpisodes || !!wallet?.passActive || st.unlocked.has(e.id);
        const pr = st.progress.get(e.id);
        return {
          id: e.id,
          number: e.number,
          title: e.title,
          durationSec: e.durationSec,
          videoUrl: open ? e.videoUrl : null,
          subtitles: open ? sortTracks(e.subtitles, spoken) : [],
          open,
          done: !!pr?.done,
          resumeAt: pr && !pr.done ? pr.pos : 0,
          likes: likes.get(e.id) ?? 0,
          comments: comments.get(e.id) ?? 0,
          liked: liked.has(e.id),
        };
      })}
      start={n}
      nextSeries={nextSeries && { slug: nextSeries.slug, title: nextSeries.title, poster: nextSeries.poster, backdrop: nextSeries.backdrop, accent: nextSeries.accent, genres: nextSeries.genres, episodes: nextSeries.episodeCount }}
      signedIn={!!v}
      coins={wallet?.total ?? 0}
      passActive={!!wallet?.passActive}
      inList={st.inList}
      spoken={spoken}
      subtitles={prefs && prefs.subtitles !== null ? { on: prefs.subtitles, lang: prefs.subtitleLanguage } : null}
      autoplayNext={prefs?.autoplayNext ?? true}
      passPrice={PRODUCTS.find((x) => x.id === "pass_week")!}
    />
  );
}
