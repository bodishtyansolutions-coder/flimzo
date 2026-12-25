import "server-only";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { ask, context, Held, RULES, upTo } from "./assistant";
import { needKey } from "./connections";
import { getDb, newId, schema, type DB } from "./db";
import type { Reader, Reading, Readings, Version } from "./db/schema";
import { mergeDirection, TEMPOS } from "./direction";
import { getModel } from "./models";
import { cutScene } from "./prompt";
import { better, passes, READERS, scoreOf } from "./readings";
import { checkScript } from "./script-check";
import { getLimits } from "./settings";

/**
 * The writing team: a writer drafts, three readers who never see each other's opinion look for different problems,
 * and the writer rewrites. The best version is kept, which is not always the last one.
 */
export const ROUNDS = 3; // versions at most: a first one and two rewrites

const LINE = z.object({ kind: z.enum(["action", "dialogue", "performance", "lighting", "camera"]), text: upTo(1000).pipe(z.string().min(1)), character: z.string().nullish() });
const DRAFT = z.object({
  hook: upTo(600),
  cliffhanger: upTo(600),
  scenes: z.array(z.object({ title: upTo(120), location: z.string().nullish(), time: upTo(40).default("Night"), lines: z.array(LINE).min(1).max(120) })).min(1).max(8),
});
const READING = z.object({
  score: z.coerce.number().transform((n) => Math.min(10, Math.max(1, Math.round(n)))),
  verdict: upTo(400).default(""),
  notes: z.array(z.object({ scene: z.coerce.number().int().nullable().catch(null), problem: upTo(500), fix: upTo(600).default(""), must: z.boolean().catch(false) })).default([]).transform((n) => n.slice(0, 8)),
  facts: z.array(upTo(200)).optional().catch(undefined).transform((f) => f?.slice(0, 12)),
});

const HOW = `Score honestly: 10 is the best episode you saw this year, 8 is ready to film, 6 works but has clear weaknesses, 4 is where viewers leave. A first draft rarely earns 8. No praise. At most 6 notes, the most important first. Every note quotes the words it is about and gives a fix so concrete it could be pasted in. "must" is true only when the episode should not be filmed like this.
Shape: {"score":1-10,"verdict":"one or two sentences","notes":[{"scene":number or null,"problem","fix","must":true or false}]}`;
const JOBS: Record<Reader, string> = {
  twist: `You are the twist checker. Judge only the hook, the reversals and the ending.
- Is a conflict already moving in the first 3 seconds?
- Name the moment the truth or the power turns. Would a viewer see it coming? Was it prepared fairly, by something seen earlier?
- Is it a different kind of twist from the last episodes?
- Does the last line force the next episode, and does it lead into the one planned?
- Does anything give away the season's final twist too early?`,
  continuity: `You are the continuity checker. Compare the script with everything known so far: who knows what, who is alive, hurt or imprisoned, where people are, what they wear and carry, the time of day, how they feel about each other, what powers cost, and what later episodes need.
Only report a contradiction you can point to: quote both sides. No contradictions is a 10. Do not judge style.
Add "facts" to the shape: up to 10 short sentences with what this episode newly establishes that later episodes must respect, for example "Vesper has seen the ring" or "Radu's left hand is burned".`,
  critic: `You are the tough critic: an impatient viewer with a thumb on the screen, who has watched 500 of these dramas.
- Quote the exact line where you would swipe away, and say why.
- Which lines sound written instead of spoken? Who sounds like everybody else? What is explained instead of shown?
- What does each person want in each scene, and what does it cost them? Where is a feeling claimed without a cause?
- What is a cliché, and what would nobody expect there?
- What can't be filmed as written?`,
};

const loose = (s: string) => s.trim().toLowerCase();
/** Finds somebody by full name, or by a part of it when only one person has it. */
export function finder(list: { id: string; name: string }[]) {
  return (name: string | null | undefined) => {
    if (!name?.trim()) return null;
    const exact = list.find((x) => loose(x.name) === loose(name));
    if (exact) return exact.id;
    const near = list.filter((x) => loose(x.name).split(/[\s,]+/).includes(loose(name)));
    return near.length === 1 ? near[0].id : null;
  };
}

type Context = Awaited<ReturnType<typeof context>>;
const nameIn = (list: { id: string; name: string }[], id?: string | null) => list.find((x) => x.id === id)?.name;

export function asText(v: Version, c: Pick<Context, "people" | "places">) {
  const scenes = v.scenes.map((s, i) => `SCENE ${i + 1}: ${s.title || "untitled"} | ${nameIn(c.places, s.locationId) ?? "no location"} | ${s.time}\n${s.lines.filter((l) => l.text.trim()).map((l) => `[${l.kind}] ${l.characterId ? `${nameIn(c.people, l.characterId) ?? "?"}: ` : ""}${l.text}`).join("\n")}`);
  return `HOOK: ${v.hook}\nCLIFFHANGER: ${v.cliffhanger}\n${scenes.join("\n\n")}`;
}

/** What an episode holds right now. */
export async function current(db: DB, episodeId: string): Promise<Version> {
  const [e] = await db.select().from(schema.episode).where(eq(schema.episode.id, episodeId));
  if (!e) throw new Error("That episode no longer exists");
  const scenes = await db.select().from(schema.scene).where(eq(schema.scene.episodeId, episodeId)).orderBy(asc(schema.scene.number));
  return { title: e.title, hook: e.hook, outline: e.outline, cliffhanger: e.cliffhanger, scenes: scenes.map(({ title, locationId, time, lines }) => ({ title, locationId, time, lines })) };
}

/** Puts a version into the episode. Scenes keep their place, look and filmed shots; only the writing changes. */
export async function put(tx: DB, episodeId: string, v: Version) {
  const { scenes, ...words } = v;
  await tx.update(schema.episode).set(words).where(eq(schema.episode.id, episodeId));
  const old = await tx.select({ id: schema.scene.id }).from(schema.scene).where(eq(schema.scene.episodeId, episodeId)).orderBy(asc(schema.scene.number));
  for (const [i, s] of scenes.entries()) {
    if (old[i]) await tx.update(schema.scene).set({ ...s, number: i + 1 }).where(eq(schema.scene.id, old[i].id));
    else await tx.insert(schema.scene).values({ id: newId("scn"), episodeId, number: i + 1, ...s });
  }
  const left = old.slice(scenes.length).map((s) => s.id);
  if (left.length) await tx.delete(schema.scene).where(inArray(schema.scene.id, left));
}

/** Puts episodes in line for the team. Episodes already in work are left alone. */
export async function start(episodeIds: string[], mode: "improve" | "read") {
  const db = await getDb();
  await needKey("deepseek");
  if (!(await getLimits()).paidOn) throw new Error("Paid services are off. Switch them on in Costs first.");
  const written = new Set((await db.select({ id: schema.scene.episodeId }).from(schema.scene).where(inArray(schema.scene.episodeId, episodeIds))).map((s) => s.id));
  const wanted = episodeIds.filter((e) => mode === "improve" || written.has(e));
  if (!wanted.length) throw new Error("There is no script to read yet");
  const fresh = { state: "working" as const, mode, round: 1, draft: null, readings: {}, first: null, best: null, using: "first" as const, before: null, tries: 0, note: "", queuedAt: new Date(), nextAt: new Date(), lockedUntil: null };
  let n = 0;
  for (const episodeId of wanted) {
    const row = { ...fresh, step: written.has(episodeId) ? ("read" as const) : ("write" as const) };
    const made = await db.insert(schema.review).values({ episodeId, ...row }).onConflictDoUpdate({ target: schema.review.episodeId, set: row, setWhere: sql`${schema.review.state} <> 'working'` }).returning({ id: schema.review.episodeId });
    n += made.length;
  }
  if (!n) throw new Error("The team is already working on this");
  return n;
}

export async function stop(episodeIds: string[]) {
  await (await getDb()).update(schema.review).set({ state: "stopped", note: "", lockedUntil: null }).where(and(inArray(schema.review.episodeId, episodeIds), eq(schema.review.state, "working")));
}

/** Switches between the version the team suggests and the one it replaces. Nothing is lost either way. */
export async function swap(episodeId: string) {
  const db = await getDb();
  await db.transaction(async (t) => {
    const tx = t as unknown as DB;
    const [r] = await tx.select().from(schema.review).where(eq(schema.review.episodeId, episodeId)).for("update");
    if (!r || r.state === "working") throw new Error("Wait until the team is done");
    const now = await current(tx, episodeId);
    const other = r.using === "first" ? r.best?.version : r.before;
    if (!other) throw new Error("There is no other version");
    await put(tx, episodeId, other);
    const mine = eq(schema.review.episodeId, episodeId);
    const swappedAt = new Date();
    if (r.using === "first") await tx.update(schema.review).set({ using: "best", before: now, swappedAt }).where(mine);
    else if (r.best && r.mode === "improve") await tx.update(schema.review).set({ using: "first", best: { ...r.best, version: now }, before: null, swappedAt }).where(mine);
    else await tx.update(schema.review).set({ before: now, swappedAt }).where(mine); // replaced by an import
  });
}

/** Everything the team knows, in the same order for everybody, so repeated parts are billed at the lower price. */
async function background(db: DB, c: Context, episodeId: string) {
  const ep = c.episodes.find((e) => e.id === episodeId)!;
  const reviews = new Map((await db.select().from(schema.review).where(inArray(schema.review.episodeId, c.episodes.map((e) => e.id)))).map((r) => [r.episodeId, r]));
  const known = (id: string) => {
    const r = reviews.get(id);
    return ((r?.using === "best" ? r.best?.readings : r?.first)?.continuity?.facts ?? []).map((f) => `   known: ${f}`).join("\n");
  };
  const line = (e: Context["episodes"][number]) => `${e.number}. ${e.title}: ${e.outline} / Ends on: ${e.cliffhanger}`;
  const earlier = c.episodes.filter((e) => e.number < ep.number);
  const later = c.episodes.filter((e) => e.number > ep.number);
  const last = earlier.at(-1);
  const lastScene = last && (await current(db, last.id)).scenes.at(-1);
  return `${c.bible}\n\nEARLIER EPISODES:\n${earlier.map((e) => [line(e), known(e.id)].filter(Boolean).join("\n")).join("\n") || "none, this is the first"}\n\nPLANNED AFTER THIS ONE:\n${later.map(line).join("\n") || "nothing yet"}\n\n${lastScene ? `HOW THE PREVIOUS EPISODE ENDS:\n${lastScene.lines.slice(-8).map((l) => `[${l.kind}] ${nameIn(c.people, l.characterId) ?? ""} ${l.text}`).join("\n")}\n\n` : ""}THIS EPISODE, NUMBER ${ep.number} OF ${c.season.planned}: ${ep.title}\nPlan: ${ep.outline}\nPlanned hook: ${ep.hook}\nPlanned cliffhanger: ${ep.cliffhanger}`;
}

type Row = typeof schema.review.$inferSelect;

async function write(row: Row, c: Context, about: string): Promise<Version> {
  const ep = c.episodes.find((e) => e.id === row.episodeId)!;
  const notes = row.draft && [
    ...READERS.flatMap((r) => (row.readings[r.id]?.notes ?? []).map((n) => `- ${n.must ? "MUST " : ""}${n.scene ? `Scene ${n.scene}: ` : ""}${n.problem} -> ${n.fix}`)),
    ...freeCheck(row.draft, c).map((n) => `- ${n.scene ? `Scene ${n.scene}: ` : ""}${n.text}`),
  ].join("\n");
  const answer = await ask(
    DRAFT,
    RULES,
    `${about}\n\n${row.draft ? `THE SCRIPT NOW:\n${asText(row.draft, c)}\n\nNOTES FROM THE READERS:\n${notes}\n\nYou are the writer. Rewrite this episode. Fix the cause of each note, not only the sentence it quotes. Notes are advice: where two disagree, do what makes the stronger story. Keep what already works word for word, keep the voices distinct, and do not break what later episodes need.` : "You are the writer. Write this episode in 1 to 4 scenes. Before you write, find the ending nobody expects that still keeps the plan, and prepare it with one detail seen earlier in the episode."}
Kinds of line: "camera" (framing and movement, starts a new shot), "lighting", "performance" (how someone acts), "action" (what we see), "dialogue" (spoken words only). A shot lasts 3 to 8 seconds. 120 to 170 spoken words in all. Use only the characters and locations listed.
Shape: {"hook","cliffhanger","scenes":[{"title","location":"exact location name or null","time","lines":[{"kind","text","character":"exact name or null"}]}]}`,
    { room: 24_000, think: row.tries ? "low" : "high" },
  );
  const who = finder(c.people), where = finder(c.places);
  return {
    title: ep.title, outline: ep.outline, hook: answer.hook || ep.hook, cliffhanger: answer.cliffhanger || ep.cliffhanger,
    scenes: answer.scenes.map((s) => ({ title: s.title, time: s.time || "Night", locationId: where(s.location), lines: s.lines.map(({ kind, text, character }) => { const id = who(character); return { kind, text, ...(id ? { characterId: id } : {}) }; }) })),
  };
}

function freeCheck(v: Version, c: Context) {
  const scenes = v.scenes.map((s, i) => ({ ...s, number: i + 1 }));
  const cap = TEMPOS.find((t) => t.id === mergeDirection(c.series.direction).tempo)?.cap;
  return checkScript(v, scenes, scenes.map((s) => cutScene(s.lines, c.people, getModel("muse-video-2"), s.time, cap)));
}

/** Moves the first episode in line one step. Only one step runs at a time, because each episode builds on the one before. */
export async function tickRoom(): Promise<number> {
  const db = await getDb();
  const row = await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(728115)`);
    const [r] = await tx.select({ row: schema.review }).from(schema.review)
      .innerJoin(schema.episode, eq(schema.episode.id, schema.review.episodeId))
      .innerJoin(schema.season, eq(schema.season.id, schema.episode.seasonId))
      .where(eq(schema.review.state, "working"))
      .orderBy(sql`${schema.review.lockedUntil} is null`, asc(schema.season.number), asc(schema.episode.number)).limit(1);
    if (!r || r.row.nextAt > new Date() || (r.row.lockedUntil && r.row.lockedUntil > new Date())) return;
    return (await tx.update(schema.review).set({ lockedUntil: new Date(Date.now() + 6 * 60_000) }).where(eq(schema.review.episodeId, r.row.episodeId)).returning())[0];
  });
  if (!row) return 0;
  // whoever pressed Stop, or started again, wins over an answer that arrives later
  const mine = and(eq(schema.review.episodeId, row.episodeId), eq(schema.review.state, "working"), eq(schema.review.lockedUntil, row.lockedUntil!));
  const save = (set: Partial<Row>) => db.update(schema.review).set({ lockedUntil: null, nextAt: new Date(), note: "", tries: 0, ...set }).where(mine);
  try {
    const [ep] = await db.select().from(schema.episode).where(eq(schema.episode.id, row.episodeId));
    const c = await context(ep.seasonId);
    const about = await background(db, c, row.episodeId);
    if (row.step === "write") {
      const draft = await write(row, c, about);
      await save({ draft, step: "read", readings: {}, round: row.draft ? row.round + 1 : row.round });
      return 1;
    }
    const draft = row.draft ?? (await current(db, row.episodeId));
    const readings: Readings = { ...row.readings };
    const answers = await Promise.allSettled(READERS.filter((r) => !readings[r.id]).map(async ({ id }) => {
      readings[id] = await ask<Reading>(READING, RULES, `${about}\n\nTHE SCRIPT TO JUDGE:\n${asText(draft, c)}\n\n${JOBS[id]}\n${HOW}`, { think: row.tries ? "low" : "high" });
    }));
    const failed = answers.find((a) => a.status === "rejected");
    if (failed) {
      await db.update(schema.review).set({ readings }).where(mine); // what was read stays read
      throw failed.reason;
    }
    const best = row.best && !better(readings, row.best.readings) ? row.best : { version: draft, readings, round: row.round };
    // when the team was given a script, the first round is about that one
    const given = row.first !== null || (row.best === null && (await hasScenes(db, row.episodeId)) && row.draft === null) ? (row.first ?? readings) : null;
    if (row.mode === "improve" && row.round < ROUNDS && !passes(readings)) {
      await save({ draft, readings, best, first: given, step: "write" });
      return 1;
    }
    await finish(db, row, best, given, mine);
    return 1;
  } catch (e) {
    const why = e instanceof Error && !("query" in e) ? e.message : "Something went wrong";
    if (!(e instanceof Held)) console.error("writing team", row.episodeId, why);
    if (e instanceof Held) await db.update(schema.review).set({ lockedUntil: null, nextAt: new Date(Date.now() + 60_000), note: `Waiting: ${why}` }).where(mine);
    else if (row.tries >= 2) await db.update(schema.review).set({ lockedUntil: null, state: "failed", note: why }).where(mine);
    else await db.update(schema.review).set({ lockedUntil: null, tries: row.tries + 1, nextAt: new Date(Date.now() + 15_000), note: `${why} Trying once more.` }).where(mine);
    return 1;
  }
}

const hasScenes = async (db: DB, episodeId: string) => (await db.select({ id: schema.scene.id }).from(schema.scene).where(eq(schema.scene.episodeId, episodeId)).limit(1)).length > 0;

async function finish(db: DB, row: Row, best: NonNullable<Row["best"]>, given: Readings | null, mine: ReturnType<typeof and>) {
  await db.transaction(async (t) => {
    const tx = t as unknown as DB;
    // a first draft goes straight into an empty episode; anything else waits for a yes
    const straight = row.mode === "improve" && !given && !(await hasScenes(tx, row.episodeId));
    const same = Boolean(given) && best.round === 1; // the script it was given stayed the best
    const [done] = await tx.update(schema.review).set({ state: "done", best, first: given, using: straight || same || row.mode === "read" ? "best" : "first", draft: null, readings: {}, note: "", lockedUntil: null, ...(straight ? { swappedAt: new Date() } : {}) }).where(mine).returning();
    if (done && straight) await put(tx, row.episodeId, best.version);
  });
}

/** One look at the whole plan of a season, for what no single episode shows. */
export async function readSeason(seasonId: string) {
  const c = await context(seasonId);
  if (c.episodes.length < 2) throw new Error("Add at least two episodes first");
  const reading = await ask<Reading>(
    READING,
    RULES,
    `${c.bible}\n\nTHE PLAN, ${c.episodes.length} OF ${c.season.planned} EPISODES:\n${c.episodes.map((e) => `${e.number}. ${e.title}\n   Hook: ${e.hook}\n   ${e.outline}\n   Ends on: ${e.cliffhanger}`).join("\n")}\n\nYou are the head writer. Judge the season as a whole, not single lines.
- Where does it sag? Name a run of episodes where nothing changes for good.
- Which twist or cliffhanger is used twice in different clothes?
- Which question is opened and never answered? Who disappears without a reason?
- Is the final twist prepared, and hidden, at least three times?
- Do the first 6 to 10 episodes, which are free, make somebody pay for the next one?
- Does love, money and danger each keep growing?
${HOW.replace('"scene":number or null', '"scene":the episode number the note starts at, or null').replace("episode you saw", "season you saw")}`,
  );
  await c.db.update(schema.season).set({ reading: { ...reading, at: new Date().toISOString() } }).where(eq(schema.season.id, seasonId));
}

/** What the season page shows about one episode. */
export function brief(r: Row | undefined) {
  if (!r) return null;
  const readings = (r.using === "best" ? r.best?.readings : r.first) ?? r.best?.readings;
  return { state: r.state, step: r.step, round: r.round, busy: Boolean(r.lockedUntil), note: r.note, score: scoreOf(readings), offer: r.state === "done" && r.mode === "improve" && r.using === "first" && Boolean(r.best) };
}
