import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, desc, eq, sql } from "drizzle-orm";
import { getDb, schema as s } from "@/lib/db";
import { requireAdmin } from "@/lib/session";
import { seriesStats } from "@/lib/studio-data";
import { DetailsForm } from "@/components/studio/details";
import { ArtworkForm } from "@/components/studio/artwork";
import { EpisodesManager } from "@/components/studio/episodes";
import { ReleaseForm } from "@/components/studio/release";
import { PlacementForm } from "@/components/studio/placement";
import { DangerZone } from "@/components/studio/manage";
import { StatusBadge } from "@/components/studio/ui";
import { Bars, HBars } from "@/components/admin/charts";
import { ArrowLeft, Eye, ExternalLink } from "@/components/icons";
import { cn, compact, timeAgo } from "@/lib/utils";

const nowMs = () => Date.now();

export const dynamic = "force-dynamic";

const TABS = [
  ["details", "Details"],
  ["artwork", "Artwork and trailer"],
  ["episodes", "Episodes"],
  ["release", "Release"],
  ["placement", "Placement"],
  ["stats", "Stats"],
  ["history", "History"],
  ["delete", "Delete"],
] as const;

export default async function Editor({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const tab = (await searchParams).tab ?? "details";
  const db = await getDb();
  const [x] = await db.select().from(s.series).where(eq(s.series.id, id));
  if (!x) notFound();
  const eps = await db.select().from(s.episode).where(eq(s.episode.seriesId, id)).orderBy(asc(s.episode.number));
  const live = eps.filter((e) => e.status === "published" && (!e.releaseAt || +e.releaseAt <= nowMs())).length;
  const st = await seriesStats(id, x.coinPrice);
  const checklist: [boolean, string, string][] = [
    [!!x.synopsis && !!x.tagline, "Tagline and synopsis", "details"],
    [x.genres.length > 0, "At least one genre", "details"],
    [!!x.poster, "Poster", "artwork"],
    [!!x.backdrop, "Wide image", "artwork"],
    [!!x.trailerUrl, "Trailer (recommended)", "artwork"],
    [live > 0, "A published episode", "episodes"],
  ];
  const ready = checklist.filter((c) => c[0]).length;
  return (
    <div className="space-y-6">
      <Link href="/admin/studio" className="inline-flex items-center gap-1.5 text-sm text-white/56 hover:text-white"><ArrowLeft size={15} /> Catalog</Link>
      <header className="flex flex-wrap items-center gap-5">
        <div className="relative h-24 w-16 shrink-0 overflow-hidden rounded-[10px] bg-white/5" style={{ background: `radial-gradient(120% 80% at 20% 0%, ${x.accent}55, transparent 60%), #111` }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {x.poster && <img src={x.poster} alt="" className="size-full object-cover" />}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2"><StatusBadge status={x.status} />{x.heroOrder != null && <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-semibold">Hero slide {x.heroOrder}</span>}{x.top10Pin != null && <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-semibold">Pinned Top {x.top10Pin}</span>}{x.boost > 0 && <span className="rounded-full bg-accent/20 px-2 py-0.5 text-[11px] font-semibold text-[#8fb3ff]">Boost {x.boost}</span>}</div>
          <h1 className="mt-2 truncate text-[2rem] font-semibold leading-none tracking-[-0.04em]">{x.title}</h1>
          <p className="mt-2 text-sm text-white/50">{eps.length} episodes · {live} live · {compact(st.starts)} plays in 30 days · edited {timeAgo(x.updatedAt)}</p>
        </div>
        <div className="flex gap-2">
          <a href={`/series/${x.slug}${x.status === "published" || x.status === "coming_soon" ? "" : "?preview=1"}`} target="_blank" className="btn btn-glass btn-sm gap-1.5"><Eye size={15} /> {x.status === "published" ? "View live" : "Preview"}</a>
        </div>
      </header>

      {x.status !== "published" && ready < checklist.length && (
        <div className="rounded-[16px] border border-white/8 bg-[#070709] p-4">
          <p className="text-sm font-medium">Ready to release · {ready} of {checklist.length}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {checklist.map(([ok, label, t]) => (
              <Link key={label} href={`?tab=${t}`} className={cn("rounded-full px-3 py-1 text-xs font-medium", ok ? "bg-good/15 text-good" : "bg-white/[0.06] text-white/60 hover:text-white")}>{ok ? "✓" : "○"} {label}</Link>
            ))}
          </div>
        </div>
      )}

      <nav className="no-scrollbar -mx-1 flex gap-1 overflow-x-auto border-b border-white/8 px-1">
        {TABS.map(([k, l]) => (
          <Link key={k} href={`?tab=${k}`} className={cn("-mb-px shrink-0 border-b-2 px-3 pb-3 pt-1 text-sm font-medium transition-colors", tab === k ? "border-accent text-white" : "border-transparent text-white/50 hover:text-white", k === "delete" && "ml-auto")}>{l}</Link>
        ))}
      </nav>

      {tab === "details" && (
        <DetailsForm
          key={+x.updatedAt}
          id={x.id}
          init={{ title: x.title, slug: x.slug, tagline: x.tagline, synopsis: x.synopsis, genres: x.genres, tags: x.tags, cast: x.cast, maturity: x.maturity, language: x.language, freeEpisodes: x.freeEpisodes, coinPrice: x.coinPrice, accent: x.accent, seoTitle: x.seoTitle ?? "", seoDescription: x.seoDescription ?? "" }}
        />
      )}
      {tab === "artwork" && <ArtworkForm id={x.id} title={x.title} tagline={x.tagline} accent={x.accent} init={{ poster: x.poster, backdrop: x.backdrop, logo: x.logo ?? "", trailerUrl: x.trailerUrl ?? "" }} />}
      {tab === "episodes" && (
        <EpisodesManager
          seriesId={x.id}
          slug={x.slug}
          freeEpisodes={x.freeEpisodes}
          episodes={eps.map((e) => ({ id: e.id, number: e.number, title: e.title, durationSec: e.durationSec, videoUrl: e.videoUrl, thumbnail: e.thumbnail, synopsis: e.synopsis, subtitleUrl: e.subtitleUrl, status: e.status, releaseAt: e.releaseAt?.toISOString() ?? null, views: st.perEp.get(e.number) ?? 0 }))}
        />
      )}
      {tab === "release" && <ReleaseForm key={x.status + String(x.releaseAt)} id={x.id} status={x.status} releaseAt={x.releaseAt?.toISOString() ?? null} reminders={st.reminders} liveEpisodes={live} />}
      {tab === "placement" && <Placement id={x.id} live={x.status === "published"} hero={x.heroOrder} pin={x.top10Pin} boost={x.boost} />}
      {tab === "stats" && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {[
              ["Plays (30d)", compact(st.starts)],
              ["Viewers (30d)", compact(st.viewers)],
              ["Finished episodes", compact(st.completes)],
              ["Saved to My List", compact(st.list)],
              ["Waiting (reminders)", compact(st.reminders)],
              ["Likes · comments", `${compact(st.likes)} · ${compact(st.comments)}`],
              ["Episodes unlocked", `${compact(st.unlocks)} · ${compact(st.coins)} coins`],
              ["Ratings", `${st.love} love · ${st.like} like · ${st.dislike} not for me`],
            ].map(([l, v]) => (
              <div key={l} className="rounded-[14px] border border-white/8 bg-[#070709] p-4">
                <p className="text-xs text-white/50">{l}</p>
                <p className="mt-1.5 text-xl font-semibold tracking-[-0.02em]">{v}</p>
              </div>
            ))}
          </div>
          <section className="rounded-[18px] border border-white/8 bg-[#070709] p-5">
            <p className="mb-4 font-semibold">Plays per day</p>
            <Bars data={st.daily} label="Plays per day, last 30 days" />
          </section>
          <section className="rounded-[18px] border border-white/8 bg-[#070709] p-5">
            <p className="mb-1 font-semibold">Where people stop</p>
            <p className="mb-4 text-sm text-white/50">Plays of each episode. A big drop after a free episode is where the paywall bites.</p>
            <HBars rows={eps.slice(0, 30).map((e) => ({ label: `Ep ${e.number}${e.number === x.freeEpisodes ? " · last free" : ""}`, value: st.perEp.get(e.number) ?? 0 }))} />
          </section>
        </div>
      )}
      {tab === "history" && <History id={x.id} />}
      {tab === "delete" && <DangerZone id={x.id} title={x.title} status={x.status} />}
      <p className="text-xs text-white/30">
        Public page <a className="inline-flex items-center gap-1 underline" href={`/series/${x.slug}`} target="_blank">/series/{x.slug} <ExternalLink size={11} /></a>
      </p>
    </div>
  );
}

async function Placement({ id, live, hero, pin, boost }: { id: string; live: boolean; hero: number | null; pin: number | null; boost: number }) {
  const db = await getDb();
  const rows = await db.select().from(s.collection).orderBy(asc(s.collection.position));
  const mine = await db.select({ c: s.collectionItem.collectionId }).from(s.collectionItem).where(eq(s.collectionItem.seriesId, id));
  return (
    <PlacementForm
      key={`${hero}-${pin}-${boost}-${mine.length}`}
      id={id}
      live={live}
      rows={rows.map((r) => ({ id: r.id, title: r.title, placement: r.placement, visible: r.visible }))}
      init={{ hero: hero != null, heroSlot: hero, top10Pin: pin, boost, collections: mine.map((m) => m.c) }}
    />
  );
}

async function History({ id }: { id: string }) {
  const db = await getDb();
  const rows = await db.select().from(s.contentLog).where(eq(s.contentLog.seriesId, id)).orderBy(desc(s.contentLog.createdAt)).limit(100);
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(s.contentLog).where(eq(s.contentLog.seriesId, id));
  return (
    <section className="rounded-[18px] border border-white/8 bg-[#070709] p-5">
      <p className="font-semibold">Change history <span className="text-white/40">· {Number(n)}</span></p>
      {rows.length === 0 && <p className="mt-4 text-sm text-white/40">No changes recorded yet.</p>}
      <div className="mt-4 divide-y divide-white/[0.06]">
        {rows.map((r) => (
          <div key={r.id} className="flex flex-wrap items-baseline justify-between gap-2 py-2.5 text-sm">
            <p><span className="font-medium capitalize">{r.action}</span> <span className="text-white/60">{r.detail}</span></p>
            <p className="text-xs text-white/40">{r.userName ?? "System"} · {timeAgo(r.createdAt)}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
