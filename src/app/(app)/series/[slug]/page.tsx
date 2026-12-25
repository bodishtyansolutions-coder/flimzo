import Link from "next/link";
import { notFound } from "next/navigation";
import { Play, Lock, Check } from "@/components/icons";
import { Poster } from "@/components/poster";
import { Rail } from "@/components/browse/rail";
import { Card } from "@/components/browse/card";
import { toCard } from "@/lib/cards";
import { SeriesActions } from "@/components/app/series-actions";
import { TitleArt } from "@/components/browse/title-art";
import { RemindButton } from "@/components/app/remind-button";
import { getSeries, listSeries, viewerState, withMatch } from "@/lib/catalog";
import { getViewer } from "@/lib/session";
import { getWallet } from "@/lib/wallet";
import { languageName, sortTracks, spokenLang } from "@/lib/languages";
import { formatDuration, compact } from "@/lib/utils";
import { and, eq, inArray } from "drizzle-orm";
import { getDb, schema as dbs } from "@/lib/db";
import { toCards } from "@/lib/tales";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const d = await getSeries((await params).slug);
  return d ? { title: d.series.seoTitle || d.series.title, description: d.series.seoDescription || d.series.tagline, openGraph: { images: d.series.backdrop ? [d.series.backdrop] : [] } } : {};
}

export default async function SeriesPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ preview?: string }> }) {
  const { slug } = await params;
  const v = await getViewer();
  const staff = v?.role === "admin" || v?.role === "support";
  const preview = staff && (await searchParams).preview === "1";
  const data = await getSeries(slug, { preview });
  if (!data) notFound();
  const publicStatus = data.series.status === "published" || data.series.status === "coming_soon";
  if (!publicStatus && !preview) notFound();
  const [series] = await withMatch(v?.id ?? null, [data.series]);
  const st = await viewerState(v?.id ?? null, series.id);
  const w = v ? await getWallet(v.id) : null;
  const pass = !!w?.passActive;
  const eps = data.episodes;
  const lastWatched = [...st.progress.entries()]
    .map(([id, p]) => ({ ep: eps.find((e) => e.id === id)!, ...p }))
    .filter((x) => x.ep)
    .sort((a, b) => b.ep.number - a.ep.number)[0];
  const resume = lastWatched ? (lastWatched.done ? Math.min(lastWatched.ep.number + 1, eps.length) : lastWatched.ep.number) : 1;
  const db = await getDb();
  const [basedOn] = await toCards(await db.select().from(dbs.tale).where(and(eq(dbs.tale.seriesId, series.id), inArray(dbs.tale.status, ["production", "released"]))).limit(1));
  const more = (await withMatch(v?.id ?? null, await listSeries()))
    .filter((x) => x.id !== series.id)
    .sort((a, b) => b.genres.filter((g) => series.genres.includes(g)).length - a.genres.filter((g) => series.genres.includes(g)).length)
    .slice(0, 10);
  const soon = series.status !== "published" && !preview;
  const upcoming = data.upcoming;
  // every language at least one episode has
  const subtitles = sortTracks([...new Set(eps.flatMap((e) => e.subtitles.map((t) => t.lang)))].map((lang) => ({ lang })), spokenLang(series.language));

  return (
    <div>
      <section className="relative isolate min-h-[min(78vh,760px)] overflow-hidden">
        <div className="absolute inset-y-0 right-0 -z-10 w-full lg:w-[72%]">
          <Poster src={series.backdrop} title={series.title} accent={series.accent} showTitle={false} className="size-full" sizes="75vw" priority />
          <div className="absolute inset-0 bg-gradient-to-r from-black via-black/60 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-t from-black via-transparent to-black/30" />
        </div>
        <div className="px-page flex min-h-[min(78vh,760px)] flex-col justify-end pb-10 pt-24">
          <div className="max-w-2xl animate-fade-up">
            <div className="flex flex-wrap gap-1.5">
              {preview && <span className="tag">Preview · {series.status}</span>}
              {soon && <span className="tag">Coming soon{series.releaseAt ? ` · ${series.releaseAt.toLocaleDateString("en-US", { month: "short", day: "numeric" })}` : ""}</span>}
              {upcoming.length > 0 && !soon && <span className="tag">New episodes weekly</span>}
              <span className="tag">Flimza original</span>
            </div>
            <TitleArt as="h1" title={series.title} logo={series.logo} imgClassName="max-h-[clamp(5rem,12vw,10rem)]" className="mt-4 text-balance text-[clamp(2.5rem,6vw,5.5rem)] font-semibold uppercase leading-[0.88] tracking-[-0.04em]" />
            <p className="mt-3 text-lg text-white/78">{series.tagline}</p>
            <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-[15px] font-medium text-white/90">
              <span className="rating">{series.match}% match</span>
              <span>{series.createdAt.getFullYear()}</span>
              {series.genres.slice(0, 2).map((g) => (
                <Link key={g} href={`/discover?genre=${encodeURIComponent(g)}`} className="hover:underline">{g}</Link>
              ))}
              {!soon && <span>{eps.length} episodes</span>}
              <span>{series.language}</span>
              <span className="rounded border border-white/30 px-1.5 text-xs leading-5">{series.maturity}</span>
              {series.views > 0 && <span className="text-white/56">{compact(series.views)} {series.views === 1 ? "play" : "plays"}</span>}
            </p>
            <p className="mt-4 line-clamp-3 max-w-xl text-[15px] leading-relaxed text-white/78">{series.synopsis}</p>
            {basedOn && (
              <p className="mt-3 text-sm text-white/56">
                Based on a true story by{" "}
                <Link href={`/stories/${basedOn.slug}`} className="text-white/90 underline-offset-2 hover:underline">{basedOn.author.name}</Link>
              </p>
            )}
            {subtitles.length > 0 && (
              <p className="mt-3 text-sm text-white/56">
                Subtitles: <span className="text-white/90">{subtitles.map((t) => languageName(t.lang)).join(", ")}</span>
              </p>
            )}
            {series.cast.length > 0 && (
              <p className="mt-3 text-sm text-white/56">
                Starring: <span className="text-white/90">{series.cast.map((c) => c.name).join(", ")}</span>
              </p>
            )}
            <div className="mt-7 flex flex-wrap items-center gap-2.5">
              {soon ? (
                <RemindButton seriesId={series.id} initial={st.reminded} />
              ) : (
                <Link href={`/watch/${series.slug}/${resume}`} className="btn btn-brand h-11 gap-2 px-7">
                  <Play size={17} fill="currentColor" /> {resume > 1 ? `Continue episode ${resume}` : "Watch free"}
                </Link>
              )}
              <SeriesActions seriesId={series.id} slug={series.slug} title={series.title} inList={st.inList} rating={st.rating} />
            </div>
            {!soon && (
              <p className="mt-5 text-xs text-white/45">
                Episodes 1 to {series.freeEpisodes} are free. {pass ? "Your Flimza Pass unlocks everything." : `Then ${series.coinPrice} coins per episode, or unlimited with Flimza Pass.`}
              </p>
            )}
          </div>
        </div>
      </section>

      {!soon && (
        <section className="px-page mt-4">
          <div className="flex items-end justify-between">
            <h2 className="text-[1.375rem] font-semibold tracking-[-0.02em]">Episodes</h2>
            <p className="text-sm text-white/56">{eps.length} episodes · about {Math.round(eps.reduce((a, e) => a + e.durationSec, 0) / 60)} min total</p>
          </div>
          <div className="mt-4 grid grid-cols-5 gap-2 sm:grid-cols-8 md:grid-cols-10 lg:grid-cols-12 xl:grid-cols-16">
            {eps.map((e) => {
              const free = e.number <= series.freeEpisodes;
              const open = free || pass || st.unlocked.has(e.id);
              const p = st.progress.get(e.id);
              return (
                <Link
                  key={e.id}
                  href={`/watch/${series.slug}/${e.number}`}
                  title={`${e.number}. ${e.title} · ${formatDuration(e.durationSec)}`}
                  className={`relative flex aspect-square flex-col items-center justify-center rounded-[10px] text-[15px] font-semibold transition-colors duration-200 ${
                    e.number === resume ? "bg-accent text-white" : "bg-ink-3 hover:bg-ink-4"
                  }`}
                >
                  {e.number}
                  {!open && <Lock size={11} className="absolute right-2 top-2 opacity-60" />}
                  {free && e.number !== resume && <span className="absolute bottom-1.5 text-[9px] font-medium uppercase tracking-wider text-good">Free</span>}
                  {p?.done && <Check size={11} className="absolute left-2 top-2 text-good" />}
                </Link>
              );
            })}
            {upcoming.map((e) => (
              <div key={e.id} title={`${e.number}. ${e.title} · out ${e.releaseAt!.toLocaleDateString()}`} className="relative flex aspect-square flex-col items-center justify-center rounded-[10px] border border-dashed border-white/15 text-[15px] font-semibold text-white/40">
                {e.number}
                <span className="absolute bottom-1.5 text-[9px] font-medium uppercase tracking-wider">{e.releaseAt!.toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      <Rail title="More like this" className="mt-12">
        {more.map((x) => <Card key={x.id} it={toCard(x)} />)}
      </Rail>
    </div>
  );
}
