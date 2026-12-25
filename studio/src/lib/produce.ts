import "server-only";
import { eq, and } from "drizzle-orm";
import { findBlender } from "./blender";
import { getDb, newId, schema } from "./db";
import { mergeDirection, TEMPOS, type Direction } from "./direction";
import { references } from "./engine";
import { getModel, priceOf } from "./models";
import { cutScene, pictureCount } from "./prompt";
import { OPENING_SECONDS, openingOf, suitsBlender } from "./recipe";
import { getLimits } from "./settings";

export async function mustBeLocked(ids: string[]) {
  const refs = await references(await getDb(), ids);
  const open = refs.filter((r) => !r.locked);
  if (open.length) throw new Error(`Lock ${open.map((o) => o.name).join(", ")} first, so the look can't change between shots`);
}

export type SendOptions = { model: string; remember: boolean; useBlender: boolean; opening: boolean };

/** Cuts a saved scene into shots, without sending anything. `usd` is one try each. */
export async function planScene(sceneId: string, o: SendOptions) {
  const db = await getDb();
  const [row] = await db
    .select({ scene: schema.scene, episode: schema.episode, season: schema.season, look: schema.series.direction })
    .from(schema.scene)
    .innerJoin(schema.episode, eq(schema.episode.id, schema.scene.episodeId))
    .innerJoin(schema.season, eq(schema.season.id, schema.episode.seasonId))
    .innerJoin(schema.series, eq(schema.series.id, schema.season.seriesId))
    .where(eq(schema.scene.id, sceneId));
  if (!row) throw new Error("Save the scene first");
  const m = getModel(o.model);
  const people = await db.select({ id: schema.asset.id, name: schema.asset.name }).from(schema.asset).where(and(eq(schema.asset.seriesId, row.season.seriesId), eq(schema.asset.type, "character")));
  const { tempo, ...look } = mergeDirection(row.look, row.scene.direction);
  // the tempo decides where the script is cut, so each piece is one take
  const direction: Direction = { ...look, tempo: "one-take" };
  const cut = cutScene(row.scene.lines, people, m, row.scene.time, TEMPOS.find((t) => t.id === tempo)?.cap);
  if (!cut.length) throw new Error(`Scene ${row.scene.number} has no lines yet`);
  const [place] = row.scene.locationId ? await db.select({ name: schema.asset.name, recipe: schema.asset.recipe }).from(schema.asset).where(eq(schema.asset.id, row.scene.locationId)) : [];
  const blender = (await findBlender()) !== null;
  const shots = cut.map((s) => ({ ...s, recipe: o.useBlender && blender ? suitsBlender(s, place ?? null, direction) : null }));
  if (o.opening && place?.recipe && blender) shots.unshift({ prompt: `Time: ${row.scene.time}\nOpening view of ${place.name}.`, seconds: OPENING_SECONDS, characterIds: [], recipe: openingOf(place.recipe, row.scene.time, direction) });
  const ids = (s: { characterIds: string[] }) => [...s.characterIds, ...(row.scene.locationId ? [row.scene.locationId] : [])];
  const refs = await references(db, [...new Set(shots.flatMap(ids))]);
  const usd = shots.reduce((n, s) => n + (s.recipe ? 0 : priceOf(m, s.seconds, pictureCount(refs.filter((r) => ids(s).includes(r.id)).map((r) => ({ id: r.id, type: r.type, kinds: r.images.map((i) => i.kind) })), m.maxPictures))), 0);
  return { ...row, m, shots, direction, ids, usd };
}

export async function sendScene(sceneId: string, o: SendOptions) {
  const p = await planScene(sceneId, o);
  await mustBeLocked([...new Set([...p.shots.flatMap(p.ids), ...(p.scene.locationId ? [p.scene.locationId] : [])])]);
  const { tries } = await getLimits();
  const batchId = newId("bat");
  await (await getDb()).transaction(async (tx) => {
    await tx.insert(schema.batch).values({ id: batchId, kind: "scene", sceneId, title: `S${p.season.number} E${p.episode.number}, scene ${p.scene.number}` });
    await tx.insert(schema.shot).values(p.shots.map((s, i) => ({ id: newId("shot"), batchId, number: i + 1, prompt: s.prompt, direction: p.direction, seriesId: p.season.seriesId, seconds: s.seconds, model: s.recipe ? "blender" : p.m.id, recipe: s.recipe, maxTries: tries, remember: o.remember, assetIds: p.ids(s) })));
  });
  const made = p.shots.filter((s) => s.recipe).length;
  return { id: batchId, message: `${p.shots.length} ${p.shots.length === 1 ? "shot" : "shots"} sent to production${made ? `, ${made} of them to Blender` : ""}` };
}
