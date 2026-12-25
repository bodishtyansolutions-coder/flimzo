import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, eq, inArray, sql } from "drizzle-orm";
import { SeriesPlan } from "@/components/series";
import { PresetsProvider } from "@/components/look";
import { getPresets } from "@/lib/library";
import { getDb, schema } from "@/lib/db";
import { connected } from "@/lib/connections";
import { brief } from "@/lib/room";
import { getLimits } from "@/lib/settings";

export const metadata: Metadata = { title: "Series plan" };

export default async function SeriesPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ season?: string }> }) {
  const db = await getDb();
  const [s] = await db.select().from(schema.series).where(eq(schema.series.id, (await params).id));
  if (!s) notFound();
  const seasons = await db.select().from(schema.season).where(eq(schema.season.seriesId, s.id)).orderBy(asc(schema.season.number));
  const wanted = (await searchParams).season;
  const now = seasons.find((x) => String(x.number) === wanted) ?? seasons[0];
  const episodes = now ? await db.select().from(schema.episode).where(eq(schema.episode.seasonId, now.id)).orderBy(asc(schema.episode.number)) : [];
  const ids = episodes.map((e) => e.id);
  const cast = ids.length ? await db.select().from(schema.episodeCast).where(inArray(schema.episodeCast.episodeId, ids)) : [];
  const scenes = ids.length ? await db.select({ episodeId: schema.scene.episodeId }).from(schema.scene).where(inArray(schema.scene.episodeId, ids)) : [];
  const assets = await db.select({ id: schema.asset.id, name: schema.asset.name, type: schema.asset.type }).from(schema.asset).where(eq(schema.asset.seriesId, s.id)).orderBy(asc(schema.asset.createdAt));
  const reviews = ids.length ? await db.select().from(schema.review).where(inArray(schema.review.episodeId, ids)) : [];
  const everywhere = seasons.length ? await db.select({ seasonId: schema.episode.seasonId, number: schema.episode.number, scenes: sql<number>`count(${schema.scene.id})::int` }).from(schema.episode).leftJoin(schema.scene, eq(schema.scene.episodeId, schema.episode.id)).where(inArray(schema.episode.seasonId, seasons.map((x) => x.id))).groupBy(schema.episode.id) : [];
  const [writer] = await db.select().from(schema.connection).where(eq(schema.connection.provider, "deepseek"));
  const pilots = ids.length ? await db.select().from(schema.pilot).where(inArray(schema.pilot.episodeId, ids)).orderBy(asc(schema.pilot.queuedAt)) : [];
  return (
    <PresetsProvider value={await getPresets()}>
      <Link href="/series" className="text-soft hover:text-white">← Series</Link>
      <SeriesPlan
        key={s.id}
        series={s}
        seasons={seasons}
        season={now ?? null}
        episodes={episodes.map((e) => ({ ...e, cast: cast.filter((c) => c.episodeId === e.id).map((c) => c.assetId), scenes: scenes.filter((x) => x.episodeId === e.id).length, review: brief(reviews.find((r) => r.episodeId === e.id)) }))}
        paidOn={(await getLimits()).paidOn}
        have={{ people: assets.filter((a) => a.type === "character"), places: assets.filter((a) => a.type === "location"), seasons: seasons.map((x) => x.number), episodes: everywhere.map((e) => ({ season: seasons.find((x) => x.id === e.seasonId)!.number, number: e.number, scenes: Number(e.scenes) })) }}
        assets={assets}
        connected={await connected()}
        pilots={pilots.map((p) => { const e = episodes.find((x) => x.id === p.episodeId)!; return { episodeId: p.episodeId, number: e.number, title: e.title, state: p.state, step: p.step, note: p.note, spent: p.spent, budget: p.plan.budget }; })}
        canWrite={writer?.status === "ok"}
      />
    </PresetsProvider>
  );
}
