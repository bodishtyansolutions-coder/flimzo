import "server-only";
import { and, desc, eq, inArray } from "drizzle-orm";
import type { Cut, Sound } from "./cut";
import { getDb, newId, schema } from "./db";
import type { SoundUse } from "./db/schema";
import { EFFECT_USD, songPrice } from "./prices";
import { matching, placeSounds, planSound, type Known, type Need } from "./soundplan";
import { drop } from "./storage";
import { addWork, musicFrom } from "./work";

export async function librarySounds(): Promise<Known[]> {
  return (await getDb()).select().from(schema.sound).orderBy(desc(schema.sound.createdAt));
}
export async function keepUpload(use: SoundUse, seriesId: string | null, assetId: string | null, s: Sound) {
  await (await getDb()).insert(schema.sound).values({ id: newId("snd"), use, seriesId, assetId, name: s.name, prompt: s.name, fileKey: s.fileKey, length: s.length, beats: s.beats });
}
export async function removeSound(id: string) {
  const db = await getDb();
  const [s] = await db.delete(schema.sound).where(eq(schema.sound.id, id)).returning();
  if (!s) return;
  // an episode that plays it keeps the file
  const cuts = await db.select({ edit: schema.cut.edit }).from(schema.cut);
  if (!cuts.some((c) => c.edit.sounds?.some((x) => x.fileKey === s.fileKey))) await drop(s.fileKey);
}

async function plan(episodeId: string, cut: Pick<Cut, "clips">) {
  const db = await getDb();
  const [row] = await db.select({ series: schema.series }).from(schema.episode).innerJoin(schema.season, eq(schema.season.id, schema.episode.seasonId)).innerJoin(schema.series, eq(schema.series.id, schema.season.seriesId)).where(eq(schema.episode.id, episodeId));
  if (!row) throw new Error("That episode no longer exists");
  const scenes = await db.select().from(schema.scene).where(eq(schema.scene.episodeId, episodeId));
  const assets = await db.select().from(schema.asset).where(eq(schema.asset.seriesId, row.series.id));
  const takes = cut.clips.length ? await db.select({ id: schema.take.id, prompt: schema.shot.prompt, assetIds: schema.shot.assetIds }).from(schema.take).innerJoin(schema.shot, eq(schema.shot.id, schema.take.shotId)).where(inArray(schema.take.id, cut.clips.map((c) => c.takeId))) : [];
  return { series: row.series, needs: planSound(cut, scenes, assets, Object.fromEntries(takes.map((t) => [t.id, t]))) };
}

/** The sounds an episode needs: what is ready, what is being made, and what is missing. */
export async function soundOf(episodeId: string, cut: Pick<Cut, "clips">) {
  const { series, needs } = await plan(episodeId, cut);
  const known = await librarySounds();
  const missing = [...new Map(needs.filter((n) => !matching(n, known)).map((n) => [`${n.use}/${n.assetId ?? n.prompt}`, n])).values()];
  const queued = (await (await getDb()).select().from(schema.work).where(and(eq(schema.work.kind, "sound"), inArray(schema.work.state, ["waiting", "sending", "working"])))).map((w) => w.input);
  const making = missing.filter((n) => queued.some((q) => q.kind === "sound" && q.use === n.use && (n.use === "effect" ? q.prompt === n.prompt : q.assetId === n.assetId)));
  const google = (await musicFrom()) === "google";
  const open = missing.filter((n) => !making.includes(n));
  return { sounds: placeSounds(needs, known), ready: needs.length - needs.filter((n) => !matching(n, known)).length, total: needs.length, making: making.length, open, usd: open.reduce((n, x) => n + priceOfNeed(x, google), 0), seriesId: series.id };
}
export const priceOfNeed = (n: Pick<Need, "use" | "seconds">, google: boolean) => (n.use === "theme" || n.use === "music" ? songPrice(n.seconds, google) : EFFECT_USD);

export async function makeMissing(episodeId: string, cut: Pick<Cut, "clips">) {
  const { open, seriesId } = await soundOf(episodeId, cut);
  for (const n of open) await addWork(n.name, { kind: "sound", use: n.use, prompt: n.prompt, seconds: n.seconds, name: n.name, seriesId, assetId: n.assetId });
  return open.length;
}
