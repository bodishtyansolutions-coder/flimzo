import "server-only";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { needKey } from "./connections";
import { getDb, newId, schema } from "./db";
import { LIGHTINGS, LIST_KEYS, optionsOf, PALETTES, type Direction, type ListKey } from "./direction";
import { book, settle, unbook } from "./settings";

/** Text that is cut to size, so one long sentence does not throw a whole answer away. */
export const upTo = (max: number) => z.string().transform((s) => s.trim().slice(0, max));
const EPISODES = z.object({ episodes: z.array(z.object({ title: upTo(120), hook: upTo(400), outline: upTo(1500), cliffhanger: upTo(400), cast: z.array(z.string()).default([]) })).min(1).max(20) });

/** Nothing is wrong with the work itself: it can go on once money or the key is sorted out. */
export class Held extends Error {}

// deepseek-flash at its busy-hour price, per token
const PRICE = { cached: 0.006e-6, input: 0.3e-6, output: 1.2e-6 };

/** Asks DeepSeek for JSON in a fixed shape. */
export async function ask<T>(shape: z.ZodType<T>, system: string, user: string, more: { room?: number; think?: "high" | "low" | "none" } = {}): Promise<T> {
  const { room = 16_000, think = "high" } = more; // thinking counts towards the room for the answer
  const key = await needKey("deepseek").catch((e) => { throw new Held(e.message); });
  // the most this can cost; a token is rarely shorter than 3 characters
  const booking = await book({ provider: "deepseek", kind: "writing", usd: ((system.length + user.length) / 3) * PRICE.input + room * PRICE.output });
  if ("stop" in booking) throw new Held(booking.stop);
  let r: Response;
  try {
    r = await fetch("https://api.deepseek.com/chat/completions", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({ model: "deepseek-flash", response_format: { type: "json_object" }, max_tokens: room, reasoning_effort: think, messages: [{ role: "system", content: `${system}\nAnswer with JSON only.` }, { role: "user", content: user }] }),
      signal: AbortSignal.timeout(280_000),
    });
  } catch {
    throw new Error("DeepSeek did not answer in time. Try again.");
  }
  if (!r.ok) {
    await unbook(booking.id);
    if (r.status === 401) throw new Held("DeepSeek did not accept the key");
    if (r.status === 402) throw new Held("The DeepSeek account has no credit left");
    throw new Error(`DeepSeek answered with error ${r.status}`);
  }
  let content = "";
  try {
    const body = (await r.json()) as { choices?: { message?: { content?: string } }[]; usage?: { prompt_tokens: number; prompt_cache_hit_tokens?: number; completion_tokens: number } };
    content = body.choices?.[0]?.message?.content ?? "";
    const u = body.usage;
    if (u) await settle(booking.id, (u.prompt_tokens - (u.prompt_cache_hit_tokens ?? 0)) * PRICE.input + (u.prompt_cache_hit_tokens ?? 0) * PRICE.cached + u.completion_tokens * PRICE.output);
  } catch (e) {
    console.error("deepseek", e);
    throw new Error("The answer was cut off. Try again.");
  }
  try {
    return shape.parse(JSON.parse(content));
  } catch {
    throw new Error("The answer was incomplete. Try again.");
  }
}

export const RULES = `You write vertical drama series with 90-second episodes, watched on a phone by someone ready to swipe away.
STRUCTURE: the hook is a conflict already moving in the first 3 seconds, never scenery or waking up. Then 2 to 4 beats, one every 10 to 15 seconds; each raises the price or moves the power to someone else. The last 5 to 10 seconds are a reveal or a cliffhanger that forces the next episode.
STRONG BEATS: hidden power revealed, the arrogant proven wrong in public, a secret relationship or identity, a deadline tonight, the viewer knowing what a character does not.
DIALOGUE: one or two short sentences at a time, under 12 words each. Say less than is meant. Every main character has their own way of speaking. Nobody explains what both already know; the past comes out in a fight or through an object.
FOR THE CAMERA: write only what can be seen or heard. One clear subject at a time, mostly close-ups, medium shots and two-shots. At most 3 locations in an episode. Name the sounds that matter. Let a strong reaction have its own silent shot.
Never copy existing shows. Everyone in romantic scenes is an adult.`;

export async function context(seasonId: string) {
  const db = await getDb();
  const [season] = await db.select().from(schema.season).where(eq(schema.season.id, seasonId));
  if (!season) throw new Error("That season no longer exists");
  const [series] = await db.select().from(schema.series).where(eq(schema.series.id, season.seriesId));
  const assets = await db.select().from(schema.asset).where(eq(schema.asset.seriesId, series.id));
  const episodes = await db.select().from(schema.episode).where(eq(schema.episode.seasonId, seasonId)).orderBy(asc(schema.episode.number));
  const people = assets.filter((a) => a.type === "character");
  const places = assets.filter((a) => a.type === "location");
  const bible = `SERIES: ${series.title}. ${series.motto}\n${series.logline}\n${series.story}\nRULES: ${series.rules}\nSEASON ${season.number}: ${season.title}. ${season.summary}\nFINAL TWIST: ${season.twist}\nCHARACTERS:\n${people.map((p) => `- ${p.name}: ${p.role}. ${p.look}`).join("\n")}\nLOCATIONS:\n${places.map((p) => `- ${p.name}: ${p.look}`).join("\n")}`;
  return { db, series, season, people, places, episodes, bible };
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

/** Reads a scene and picks the look for it. Only options the studio knows can come back. */
export async function chooseLook(text: string, about: string): Promise<Direction> {
  const keys = LIST_KEYS.filter((k) => k !== "sound");
  const menu = [...keys.map((k) => `${k}: ${optionsOf(k).map((x) => `${x.id} (${x.about || x.name})`).join(", ")}`), `palette: ${PALETTES.map((p) => `${p.id} (${p.say})`).join(", ")}`, `lighting: ${LIGHTINGS.map((l) => `${l.id} (${l.about})`).join(", ")}`].join("\n");
  const answer = await ask(
    z.record(z.string(), z.unknown()),
    "You are a director of photography. Choose the look of one shot. Answer with one flat JSON object: each key is a setting, each value is one option id. Leave a key out when the shot does not need it. Prefer few, clear choices that fit together.\nSETTINGS:\n" + menu,
    `${about}\n\nSHOT:\n${text}`,
    { room: 2000, think: "none" },
  );
  const out: Direction = {};
  for (const k of keys) if (optionsOf(k).some((x) => x.id === answer[k])) Object.assign(out, { [k satisfies ListKey]: answer[k] });
  const p = PALETTES.find((x) => x.id === answer.palette);
  const l = LIGHTINGS.find((x) => x.id === answer.lighting);
  if (p) out.palette = { id: p.id, name: p.name, colors: p.colors };
  if (l) out.lighting = { id: l.id, name: l.name, lights: l.lights };
  return out;
}
