import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { EpisodeEditor } from "@/components/episode";
import { getDb, schema } from "@/lib/db";
import { PresetsProvider } from "@/components/look";
import { getPresets } from "@/lib/library";
import { getLimits } from "@/lib/settings";

export const metadata: Metadata = { title: "Script" };

export default async function EpisodePage({ params }: { params: Promise<{ id: string }> }) {
  const db = await getDb();
  const [row] = await db
    .select({ episode: schema.episode, season: schema.season, series: schema.series })
    .from(schema.episode)
    .innerJoin(schema.season, eq(schema.season.id, schema.episode.seasonId))
    .innerJoin(schema.series, eq(schema.series.id, schema.season.seriesId))
    .where(eq(schema.episode.id, (await params).id));
  if (!row) notFound();
  const { episode, season, series } = row;
  const scenes = await db.select().from(schema.scene).where(eq(schema.scene.episodeId, episode.id)).orderBy(asc(schema.scene.number));
  const cast = await db.select().from(schema.episodeCast).where(eq(schema.episodeCast.episodeId, episode.id));
  const assets = await db.select().from(schema.asset).where(eq(schema.asset.seriesId, series.id)).orderBy(asc(schema.asset.createdAt));
  const images = assets.length ? await db.select({ assetId: schema.assetImage.assetId, kind: schema.assetImage.kind }).from(schema.assetImage).where(inArray(schema.assetImage.assetId, assets.map((a) => a.id))) : [];
  const connected = (await db.select().from(schema.connection)).filter((c) => c.status === "ok").map((c) => c.provider);
  const sent = scenes.length
    ? await db.select({ sceneId: schema.batch.sceneId, n: sql<number>`count(*)::int`, done: sql<number>`(count(*) filter (where ${schema.shot.status} = 'done'))::int` }).from(schema.shot).innerJoin(schema.batch, eq(schema.batch.id, schema.shot.batchId)).where(and(inArray(schema.batch.sceneId, scenes.map((s) => s.id)))).groupBy(schema.batch.sceneId)
    : [];
  const [review] = await db.select().from(schema.review).where(eq(schema.review.episodeId, episode.id));
  return (
    <PresetsProvider value={await getPresets()}>
      <Link href={`/series/${series.id}?season=${season.number}`} className="text-soft hover:text-white">← {series.title}, season {season.number}</Link>
      <EpisodeEditor
        key={episode.id}
        review={review ? { state: review.state, mode: review.mode, step: review.step, round: review.round, busy: Boolean(review.lockedUntil), note: review.note, first: review.first, best: review.best, using: review.using, back: Boolean(review.before) } : null}
        swappedAt={review?.swappedAt?.getTime() ?? 0}
        look={series.direction}
        episode={{ ...episode, cast: cast.map((c) => c.assetId) }}
        back={`/series/${series.id}?season=${season.number}`}
        scenes={scenes.map((s) => { const x = sent.find((b) => b.sceneId === s.id); return { ...s, sent: x ? { shots: Number(x.n), done: Number(x.done) } : null }; })}
        assets={assets.map((a) => ({ id: a.id, name: a.name, type: a.type, locked: Boolean(a.lockedAt), kinds: images.filter((i) => i.assetId === a.id).map((i) => i.kind) }))}
        connected={connected}
        paidOn={(await getLimits()).paidOn}
      />
    </PresetsProvider>
  );
}
