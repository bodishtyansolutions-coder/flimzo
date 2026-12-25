import "server-only";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { needKey } from "./connections";
import { getDb, newId, schema } from "./db";
import { LIGHTINGS, LIST_KEYS, optionsOf, PALETTES, type Direction, type ListKey } from "./direction";
import { book, unbook } from "./settings";

const LINE = z.object({ kind: z.enum(["action", "dialogue", "performance", "lighting", "camera"]), text: z.string().min(1).max(600), character: z.string().nullish() });
const EPISODES = z.object({ episodes: z.array(z.object({ title: z.string().max(120), hook: z.string().max(400), outline: z.string().max(1500), cliffhanger: z.string().max(400), cast: z.array(z.string()).default([]) })).min(1).max(20) });
const SCENES = z.object({ scenes: z.array(z.object({ title: z.string().max(120), location: z.string().nullish(), time: z.string().max(40).default("Night"), lines: z.array(LINE).min(1).max(60) })).min(1).max(6) });

/** Asks DeepSeek for JSON in a fixed shape. */
async function ask<T>(shape: z.ZodType<T>, system: string, user: string): Promise<T> {
  const key = await needKey("deepseek");
  const booking = await book({ provider: "deepseek", kind: "writing", usd: 0.02 }); // more than one answer ever costs
  if ("stop" in booking) throw new Error(booking.stop);
  let r: Response;
  try {
    r = await fetch("https://api.deepseek.com/chat/completions", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({ model: "deepseek-flash", response_format: { type: "json_object" }, max_tokens: 8000, messages: [{ role: "system", content: `${system}\nAnswer with JSON only.` }, { role: "user", content: user }] }),
      signal: AbortSignal.timeout(180_000),
    });
  } catch {
    throw new Error("DeepSeek did not answer in time. Try again.");
  }
  if (!r.ok) {
    await unbook(booking.id);
    throw new Error(r.status === 401 ? "DeepSeek did not accept the key" : r.status === 402 ? "The DeepSeek account has no credit left" : `DeepSeek answered with error ${r.status}`);
  }
  const body = (await r.json()) as { choices?: { message?: { content?: string } }[] };
  try {
    return shape.parse(JSON.parse(body.choices?.[0]?.message?.content ?? ""));
  } catch {
    throw new Error("The answer was incomplete. Try again.");
  }
}

const RULES = `You write vertical drama series with 90-second episodes, watched on a phone by someone ready to swipe away.
STRUCTURE: the hook is a conflict already moving in the first 3 seconds, never scenery or waking up. Then 2 to 4 beats, one every 10 to 15 seconds; each raises the price or moves the power to someone else. The last 5 to 10 seconds are a reveal or a cliffhanger that forces the next episode.
STRONG BEATS: hidden power revealed, the arrogant proven wrong in public, a secret relationship or identity, a deadline tonight, the viewer knowing what a character does not.
DIALOGUE: one or two short sentences at a time, under 12 words each. Say less than is meant. Every main character has their own way of speaking. Nobody explains what both already know; the past comes out in a fight or through an object.
FOR THE CAMERA: write only what can be seen or heard. One clear subject at a time, mostly close-ups, medium shots and two-shots. At most 3 locations in an episode. Name the sounds that matter. Let a strong reaction have its own silent shot.
Never copy existing shows. Everyone in romantic scenes is an adult.`;

async function context(seasonId: string) {
  const db = await getDb();
  const [season] = await db.select().from(schema.season).where(eq(schema.season.id, seasonId));
  if (!season) throw new Error("That season no longer exists");
  const [series] = await db.select().from(schema.series).where(eq(schema.series.id, season.seriesId));
  const assets = await db.select().from(schema.asset).where(eq(schema.asset.seriesId, series.id));
  const episodes = await db.select().from(schema.episode).where(eq(schema.episode.seasonId, seasonId)).orderBy(asc(schema.episode.number));
  const people = assets.filter((a) => a.type === "character");
  const places = assets.filter((a) => a.type === "location");
  const bible = `SERIES: ${series.title}. ${series.motto}\n${series.logline}\n${series.story}\nRULES: ${series.rules}\nSEASON ${season.number}: ${season.title}. ${season.summary}\nFINAL TWIST: ${season.twist}\nCHARACTERS:\n${people.map((p) => `- ${p.name}: ${p.role}. ${p.look}`).join("\n")}\nLOCATIONS:\n${places.map((p) => `- ${p.name}: ${p.look}`).join("\n")}`;
  return { db, season, people, places, episodes, bible };
}

/** Plans the next episodes of a season, continuing from the ones already there. */
export async function planEpisodes(seasonId: string, count: number) {
  const { db, season, people, episodes, bible } = await context(seasonId);
  const from = (episodes.at(-1)?.number ?? 0) + 1;
  const n = Math.min(count, 10, season.planned - from + 1);
  if (n < 1) throw new Error("This season already has all its episodes");
  const { episodes: made } = await ask(
    EPISODES,
    `${RULES}\nShape: {"episodes":[{"title","hook","outline","cliffhanger","cast":["exact character names"]}]}`,
    `${bible}\n\nThe season has ${season.planned} episodes. SO FAR:\n${episodes.map((e) => `${e.number}. ${e.title}: ${e.outline} / ${e.cliffhanger}`).join("\n") || "none"}\n\nPlan episodes ${from} to ${from + n - 1}. Give exactly ${n}.`,
  );
  for (const [i, e] of made.slice(0, n).entries()) {
    const id = newId("ep");
    await db.insert(schema.episode).values({ id, seasonId, number: from + i, title: e.title, hook: e.hook, outline: e.outline, cliffhanger: e.cliffhanger });
    const cast = people.filter((p) => e.cast.includes(p.name));
    if (cast.length) await db.insert(schema.episodeCast).values(cast.map((p) => ({ episodeId: id, assetId: p.id })));
  }
}

/** Writes the scenes of an episode that has none yet. */
export async function writeScenes(episodeId: string) {
  const db0 = await getDb();
  const [ep] = await db0.select().from(schema.episode).where(eq(schema.episode.id, episodeId));
  if (!ep) throw new Error("That episode no longer exists");
  const { db, people, places, episodes, bible } = await context(ep.seasonId);
  if ((await db.select({ id: schema.scene.id }).from(schema.scene).where(eq(schema.scene.episodeId, episodeId))).length) throw new Error("This episode already has scenes. Delete them first to start again.");
  const before = episodes.find((e) => e.number === ep.number - 1);
  const { scenes } = await ask(
    SCENES,
    `${RULES}\nWrite the script as lines. Kinds: "camera" (framing and movement, starts a new shot), "lighting", "performance" (how someone acts), "action" (what we see), "dialogue" (spoken words only). Each shot lasts 3 to 8 seconds. Total spoken words: 120 to 170.\nShape: {"scenes":[{"title","location":"exact location name or null","time","lines":[{"kind","text","character":"exact name or null"}]}]}`,
    `${bible}\n\n${before ? `PREVIOUS EPISODE ENDED: ${before.cliffhanger}\n` : ""}EPISODE ${ep.number}: ${ep.title}\nHook: ${ep.hook}\nWhat happens: ${ep.outline}\nCliffhanger: ${ep.cliffhanger}\n\nWrite 1 to 4 scenes.`,
  );
  await db.insert(schema.scene).values(
    scenes.map((s, i) => ({
      id: newId("scn"),
      episodeId,
      number: i + 1,
      title: s.title,
      time: s.time,
      locationId: places.find((p) => p.name === s.location)?.id ?? null,
      lines: s.lines.map((l) => ({ kind: l.kind, text: l.text, ...(l.character ? { characterId: people.find((p) => p.name === l.character)?.id } : {}) })),
    })),
  );
}

/** Reads a scene and picks the look for it. Only options the studio knows can come back. */
export async function chooseLook(text: string, about: string): Promise<Direction> {
  const keys = LIST_KEYS.filter((k) => k !== "sound");
  const menu = [...keys.map((k) => `${k}: ${optionsOf(k).map((x) => `${x.id} (${x.about || x.name})`).join(", ")}`), `palette: ${PALETTES.map((p) => `${p.id} (${p.say})`).join(", ")}`, `lighting: ${LIGHTINGS.map((l) => `${l.id} (${l.about})`).join(", ")}`].join("\n");
  const answer = await ask(
    z.record(z.string(), z.unknown()),
    "You are a director of photography. Choose the look of one shot. Answer with one flat JSON object: each key is a setting, each value is one option id. Leave a key out when the shot does not need it. Prefer few, clear choices that fit together.\nSETTINGS:\n" + menu,
    `${about}\n\nSHOT:\n${text}`,
  );
  const out: Direction = {};
  for (const k of keys) if (optionsOf(k).some((x) => x.id === answer[k])) Object.assign(out, { [k satisfies ListKey]: answer[k] });
  const p = PALETTES.find((x) => x.id === answer.palette);
  const l = LIGHTINGS.find((x) => x.id === answer.lighting);
  if (p) out.palette = { id: p.id, name: p.name, colors: p.colors };
  if (l) out.lighting = { id: l.id, name: l.name, lights: l.lights };
  return out;
}
