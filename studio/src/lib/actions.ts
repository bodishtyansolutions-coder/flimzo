"use server";
import { and, eq, inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { z } from "zod";
import * as assets from "./assets";
import * as assistant from "./assistant";
import { allowAttempt, assertOwner, clearAttempts, endSession, startSession } from "./auth";
import * as connections from "./connections";
import type { Cut, CutClip, Sound } from "./cut";
import { getDb, newId, schema } from "./db";
import type { ShotPicture } from "./db/schema";
import { mergeDirection, type Direction } from "./direction";
import { directionShape, lightingShape, paletteShape } from "./direction-schema";
import { references } from "./engine";
import * as finish from "./finish";
import * as library from "./library";
import { clampSeconds, getModel, MODELS, PROVIDERS } from "./models";
import { saveComfy as storeComfy, type Comfy } from "./comfy";
import * as pilots from "./pilot";
import { mustBeLocked, sendScene } from "./produce";
import { adapterFor } from "./providers";
import { EFFECTS, recipeFor, SETS, TIMES, WEATHERS } from "./recipe";
import * as sounds from "./sounds";
import { saveLanguages as storeLanguages, translateAll } from "./translate";
import { deliver } from "./deliver";
import { timeWords } from "./listen";
import { addWork } from "./work";
import * as room from "./room";
import { importFile } from "./import";
import { checkPassword, hashPassword, sameText } from "./secret";
import { saveLimits } from "./settings";

export type Result = { ok: true; id?: string; message?: string; direction?: Direction; picture?: ShotPicture; clips?: CutClip[]; sounds?: Sound[]; ratio?: Cut["ratio"] } | { ok: false; error: string };

/** Runs an action for the signed-in owner and turns problems into a sentence for the screen. */
async function act(work: () => Promise<{ id?: string; message?: string; direction?: Direction; picture?: ShotPicture; clips?: CutClip[]; sounds?: Sound[]; ratio?: Cut["ratio"] } | void>): Promise<Result> {
  try {
    await assertOwner();
    const r = await work();
    revalidatePath("/", "layout");
    return { ok: true, ...(r ?? {}) };
  } catch (e) {
    if (e instanceof z.ZodError) return { ok: false, error: "Some fields are empty or too long" };
    // database errors can contain the whole query: log them, don't show them
    if (e instanceof Error && !("query" in e)) return { ok: false, error: e.message };
    console.error(e);
    return { ok: false, error: "Something went wrong. Try again." };
  }
}
const text = (max: number) => z.string().trim().max(max);
const id = z.string().min(1).max(60);

// ── Sign-in ────────────────────────────────────────────────
export async function signIn(_: string | null, form: FormData): Promise<string | null> {
  const password = String(form.get("password") ?? "");
  if (!(await allowAttempt())) return "Too many tries. Wait 10 minutes.";
  const db = await getDb();
  const [owner] = await db.select().from(schema.owner);
  if (!owner) {
    if (password.length < 10) return "Use at least 10 characters";
    const code = process.env.STUDIO_SETUP_CODE;
    if (process.env.NODE_ENV === "production" && !code) return "Set STUDIO_SETUP_CODE on the server first";
    if (code && !sameText(String(form.get("code") ?? ""), code)) return "The setup code is not right";
    const made = await db.insert(schema.owner).values({ id: "owner", passwordHash: hashPassword(password) }).onConflictDoNothing().returning();
    if (!made.length) return "A password already exists. Sign in with it.";
  } else if (!checkPassword(password, owner.passwordHash)) return "Wrong password";
  await clearAttempts();
  await startSession();
  redirect("/");
}

export async function signOut() {
  await endSession();
  redirect("/login");
}

// ── Connections and limits ─────────────────────────────────
const provider = z.enum(PROVIDERS.map((p) => p.id) as [string, ...string[]]) as unknown as z.ZodType<(typeof PROVIDERS)[number]["id"]>;

export const saveKey = async (p: string, key: string) =>
  act(async () => {
    const value = key.trim();
    if (value.length < 8 || /\s/.test(value)) throw new Error("That doesn't look like a key. Copy it again.");
    await connections.saveKey(provider.parse(p), value);
    const t = await connections.testKey(provider.parse(p));
    if (t.status !== "ok") throw new Error(`Saved, but the test failed: ${t.message}`);
    return { message: t.message };
  });
export const testKey = async (p: string) =>
  act(async () => {
    const t = await connections.testKey(provider.parse(p));
    if (t.status !== "ok") throw new Error(t.message);
    return { message: t.message };
  });
export const removeKey = async (p: string) => act(async () => void (await (await getDb()).delete(schema.connection).where(eq(schema.connection.provider, provider.parse(p)))));

const limits = z.object({ paidOn: z.boolean(), dayUsd: z.number().min(0).max(1000), tries: z.number().int().min(1).max(6), faceMin: z.number().min(0.3).max(0.8) });
export const setLimits = async (value: z.infer<typeof limits>) => act(() => saveLimits(limits.parse(value)));

// ── Series, seasons, episodes ──────────────────────────────
const seriesFields = z.object({ title: text(120).min(1), motto: text(200), logline: text(600), story: text(8000), style: text(600), rules: text(2000), direction: directionShape });
export const createSeries = async (title: string) =>
  act(async () => {
    const db = await getDb();
    const sid = newId("ser");
    await db.insert(schema.series).values({ id: sid, title: text(120).min(1).parse(title) });
    await db.insert(schema.season).values({ id: newId("sea"), seriesId: sid, number: 1, title: "Season 1" });
    return { id: sid };
  });
export const saveSeries = async (sid: string, v: z.infer<typeof seriesFields>) => act(async () => void (await (await getDb()).update(schema.series).set(seriesFields.parse(v)).where(eq(schema.series.id, id.parse(sid)))));

const seasonFields = z.object({ title: text(120).min(1), tagline: text(200), summary: text(4000), twist: text(600), planned: z.number().int().min(1).max(200) });
export const addSeason = async (seriesId: string) =>
  act(async () => {
    const db = await getDb();
    const [{ n }] = await db.select({ n: sql<number>`coalesce(max(${schema.season.number}), 0)::int` }).from(schema.season).where(eq(schema.season.seriesId, id.parse(seriesId)));
    await db.insert(schema.season).values({ id: newId("sea"), seriesId, number: Number(n) + 1, title: `Season ${Number(n) + 1}` });
  });
export const saveSeason = async (sid: string, v: z.infer<typeof seasonFields>) => act(async () => void (await (await getDb()).update(schema.season).set(seasonFields.parse(v)).where(eq(schema.season.id, id.parse(sid)))));

const episodeFields = z.object({ title: text(120).min(1), hook: text(600), outline: text(4000), cliffhanger: text(600), cast: z.array(id).max(60) });
export const addEpisode = async (seasonId: string) =>
  act(async () => {
    const db = await getDb();
    const [{ n }] = await db.select({ n: sql<number>`coalesce(max(${schema.episode.number}), 0)::int` }).from(schema.episode).where(eq(schema.episode.seasonId, id.parse(seasonId)));
    const eid = newId("ep");
    await db.insert(schema.episode).values({ id: eid, seasonId, number: Number(n) + 1, title: `Episode ${Number(n) + 1}` });
    return { id: eid };
  });
export const saveEpisode = async (eid: string, v: z.infer<typeof episodeFields>) =>
  act(async () => {
    const { cast, ...fields } = episodeFields.parse(v);
    const db = await getDb();
    await db.transaction(async (tx) => {
      await tx.update(schema.episode).set(fields).where(eq(schema.episode.id, id.parse(eid)));
      await tx.delete(schema.episodeCast).where(eq(schema.episodeCast.episodeId, eid));
      if (cast.length) await tx.insert(schema.episodeCast).values([...new Set(cast)].map((assetId) => ({ episodeId: eid, assetId })));
    });
  });
export const deleteEpisode = async (eid: string) => act(async () => void (await (await getDb()).delete(schema.episode).where(eq(schema.episode.id, id.parse(eid)))));
export const planEpisodes = async (seasonId: string, count: number) => act(() => assistant.planEpisodes(id.parse(seasonId), z.number().int().min(1).max(10).parse(count)));

// ── Script ─────────────────────────────────────────────────
const lines = z.array(z.object({ kind: z.enum(["action", "dialogue", "performance", "lighting", "camera"]), text: z.string().max(1000), characterId: id.optional() })).max(120);
const sceneFields = z.object({ title: text(120), locationId: id.nullable(), time: text(40).min(1), lines, direction: directionShape });
export const addScene = async (episodeId: string) =>
  act(async () => {
    const db = await getDb();
    const [{ n }] = await db.select({ n: sql<number>`coalesce(max(${schema.scene.number}), 0)::int` }).from(schema.scene).where(eq(schema.scene.episodeId, id.parse(episodeId)));
    await db.insert(schema.scene).values({ id: newId("scn"), episodeId, number: Number(n) + 1, lines: [{ kind: "camera", text: "" }, { kind: "action", text: "" }] });
  });
export const saveScene = async (sid: string, v: z.infer<typeof sceneFields>) => act(async () => void (await (await getDb()).update(schema.scene).set(sceneFields.parse(v)).where(eq(schema.scene.id, id.parse(sid)))));
export const deleteScene = async (sid: string) => act(async () => void (await (await getDb()).delete(schema.scene).where(eq(schema.scene.id, id.parse(sid)))));

// ── Writing team ───────────────────────────────────────────
const episodeIds = z.array(id).min(1).max(200);
export const startTeam = async (ids: string[], mode: "improve" | "read") => act(async () => void (await room.start(episodeIds.parse(ids), z.enum(["improve", "read"]).parse(mode))));
export const stopTeam = async (ids: string[]) => act(() => room.stop(episodeIds.parse(ids)));
export const swapVersion = async (ids: string[]) => act(async () => { for (const e of episodeIds.parse(ids)) await room.swap(e); });
export const readSeason = async (seasonId: string) => act(() => room.readSeason(id.parse(seasonId)));
export const importScripts = async (seriesId: string, files: string, replace: boolean) =>
  act(async () => ({ message: await importFile(id.parse(seriesId), z.string().max(15_000_000).parse(files), z.boolean().parse(replace)) }));

// ── Characters and locations ───────────────────────────────
const assetFields = z.object({ name: text(80).min(1), role: text(300), look: text(2000), lighting: text(600), voice: text(300) });
export const createAsset = async (seriesId: string, type: "character" | "location", name: string) =>
  act(async () => {
    const aid = newId("ast");
    await (await getDb()).insert(schema.asset).values({ id: aid, seriesId: id.parse(seriesId), type: z.enum(["character", "location"]).parse(type), name: text(80).min(1).parse(name) });
    return { id: aid };
  });
export const saveAsset = async (aid: string, v: z.infer<typeof assetFields>) =>
  act(async () => {
    const rows = await (await getDb()).update(schema.asset).set(assetFields.parse(v)).where(and(eq(schema.asset.id, id.parse(aid)), sql`${schema.asset.lockedAt} is null`)).returning({ id: schema.asset.id });
    if (!rows.length) throw new Error("It is locked. Unlock first to change anything.");
  });
const placeRecipe = z.object({ set: z.enum(SETS.map((s) => s.id)), time: z.enum(TIMES), weather: z.enum(WEATHERS.map((w) => w.id)), effects: z.array(z.enum(EFFECTS.map((e) => e.id))).max(6), seed: z.number().int().min(1).max(9999) });
export const drawPicture = async (aid: string, kind: string, extra: string) => act(() => assets.drawPicture(id.parse(aid), kind, text(500).parse(extra)));
export const removePicture = async (imageId: string) => act(() => assets.removePicture(id.parse(imageId)));
export const setPlace = async (aid: string, recipe: z.input<typeof placeRecipe> | null) =>
  act(async () => {
    const rows = await (await getDb()).update(schema.asset).set({ recipe: placeRecipe.nullable().parse(recipe) }).where(and(eq(schema.asset.id, id.parse(aid)), eq(schema.asset.type, "location"), sql`${schema.asset.lockedAt} is null`)).returning({ id: schema.asset.id });
    if (!rows.length) throw new Error("It is locked. Unlock first to change anything.");
  });
/** One picture of the place from Blender, free. Takes a minute or so. */
export const buildPicture = async (aid: string, kind: string) => act(() => assets.buildPicture(id.parse(aid), kind));
export const lockAsset = async (aid: string) => act(() => assets.lock(id.parse(aid)));
export const unlockAsset = async (aid: string) => act(() => assets.unlock(id.parse(aid)));

// ── Production ─────────────────────────────────────────────
/** Cuts a saved scene into shots and sends them to production. */
export const produceScene = async (sceneId: string, model: string, remember: boolean, useBlender = false, opening = false) =>
  act(() => sendScene(id.parse(sceneId), z.object({ model: z.string(), remember: z.boolean(), useBlender: z.boolean(), opening: z.boolean() }).parse({ model, remember, useBlender, opening })));

const test = z.object({ prompt: text(4000).min(5), seconds: z.number().int().min(1).max(30), ratio: z.enum(["9:16", "16:9", "1:1"]), models: z.array(z.string()).min(1).max(MODELS.length), assetIds: z.array(id).max(6) });
/** The same shot on several models, one try each, to compare them fairly. */
export const startTest = async (v: z.infer<typeof test>) =>
  act(async () => {
    const t = test.parse(v);
    await mustBeLocked(t.assetIds);
    const db = await getDb();
    const batchId = newId("bat");
    const models = [...new Set(t.models)].map(getModel);
    await db.transaction(async (tx) => {
      await tx.insert(schema.batch).values({ id: batchId, kind: "test", title: `Test: ${t.prompt.slice(0, 60)}` });
      await tx.insert(schema.shot).values(models.map((m, i) => ({ id: newId("shot"), batchId, number: i + 1, prompt: t.prompt, model: m.id, seconds: clampSeconds(m, t.seconds), ratio: t.ratio, assetIds: t.assetIds, maxTries: 1 })));
    });
    return { id: batchId };
  });

const shotPicture = z.object({ fileKey: z.string().regex(/^(pictures|posters)\/[a-z0-9_-]+\.jpg$/i), name: z.string().trim().max(120), use: z.enum(["start", "look", "object", "place", "pose"]) });
const create = z.object({ prompt: text(4000).min(5), seriesId: id.nullable(), model: z.string(), seconds: z.number().int().min(1).max(60), ratio: z.enum(["9:16", "16:9", "1:1"]), count: z.number().int().min(1).max(4), assetIds: z.array(id).max(8), pictures: z.array(shotPicture).max(12), direction: directionShape });
export type CreateInput = z.input<typeof create>;

async function fullLook(seriesId: string | null, direction: Direction) {
  if (!seriesId) return direction;
  const [s] = await (await getDb()).select({ look: schema.series.direction }).from(schema.series).where(eq(schema.series.id, seriesId));
  return mergeDirection(s?.look, direction);
}

/** One to four versions of one shot, one try each, so the price on the button is the price. */
export const createShot = async (v: CreateInput) =>
  act(async () => {
    const c = create.parse(v);
    const m = getModel(c.model);
    if (c.pictures.filter((p) => p.use === "start").length > 1) throw new Error("Only one picture can be the first frame");
    if (c.pictures.length + c.assetIds.length > m.maxPictures) throw new Error(`${m.name} takes ${m.maxPictures} pictures at most. Remove some.`);
    await mustBeLocked(c.assetIds);
    const direction = await fullLook(c.seriesId, c.direction);
    if (m.provider === "blender") {
      const looks = await references(await getDb(), c.assetIds);
      if (looks.some((r) => r.type === "character")) throw new Error("Blender makes places and effects, without people. Choose another model for this shot.");
      if (!recipeFor(c.prompt, looks[0]?.recipe ?? null, direction)) throw new Error(`Say which place it is. Blender can build: ${SETS.map((s) => s.name.toLowerCase()).join(", ")}.`);
    }
    const db = await getDb();
    const batchId = newId("bat");
    await db.transaction(async (tx) => {
      await tx.insert(schema.batch).values({ id: batchId, kind: "free", title: c.prompt.replace(/@/g, "").slice(0, 80) });
      await tx.insert(schema.shot).values(Array.from({ length: c.count }, (_, i) => ({ id: newId("shot"), batchId, number: i + 1, prompt: c.prompt, model: m.id, seconds: clampSeconds(m, c.seconds), ratio: c.ratio, assetIds: c.assetIds, seriesId: c.seriesId, pictures: c.pictures, direction, maxTries: 1 })));
    });
    return { id: batchId };
  });

/** Pictures of the shot first, for one cent each, before paying for a clip. */
export const createStills = async (v: CreateInput) =>
  act(async () => {
    const c = create.parse(v);
    await mustBeLocked(c.assetIds);
    return library.makeStills({ ...c, direction: await fullLook(c.seriesId, c.direction) });
  });

export const chooseLook = async (shot: string, seriesId: string | null) =>
  act(async () => {
    const [s] = seriesId ? await (await getDb()).select().from(schema.series).where(eq(schema.series.id, id.parse(seriesId))) : [];
    const direction = await assistant.chooseLook(text(4000).min(5).parse(shot), s ? `SERIES: ${s.title}. ${s.logline} ${s.style}` : "");
    return { direction };
  });

export const saveLook = async (seriesId: string, direction: Direction) => act(async () => void (await (await getDb()).update(schema.series).set({ direction: directionShape.parse(direction) }).where(eq(schema.series.id, id.parse(seriesId)))));

// ── Library and presets ────────────────────────────────────
export const likeClip = async (takeId: string, liked: boolean) => act(async () => void (await (await getDb()).update(schema.take).set({ liked: z.boolean().parse(liked) }).where(eq(schema.take.id, id.parse(takeId)))));
export const likePicture = async (pictureId: string, liked: boolean) => act(async () => void (await (await getDb()).update(schema.picture).set({ liked: z.boolean().parse(liked) }).where(eq(schema.picture.id, id.parse(pictureId)))));
export const removeUpload = async (pictureId: string) => act(() => library.removeUpload(id.parse(pictureId)));
/** Keeps the last frame of a clip as a picture, to start the next shot from. */
export const endOfClip = async (takeId: string) => act(() => library.endOf(id.parse(takeId)));

export const savePreset = async (kind: "palette" | "lighting", value: unknown) =>
  act(async () => {
    const pid = newId("own");
    const v = kind === "palette" ? paletteShape.parse({ ...(value as object), id: pid }) : lightingShape.parse({ ...(value as object), id: pid });
    await (await getDb()).insert(schema.preset).values({ id: pid, kind: z.enum(["palette", "lighting"]).parse(kind), value: v });
    return { id: pid };
  });
export const removePreset = async (pid: string) => act(async () => void (await (await getDb()).delete(schema.preset).where(eq(schema.preset.id, id.parse(pid)))));

// ── Editing room ───────────────────────────────────────────
const seconds = z.number().min(0).max(3600);
const span = z.tuple([seconds, seconds]);
const fileIn = (folder: string) => z.string().regex(new RegExp(`^${folder}/[a-z0-9_-]+\\.[a-z0-9]+$`, "i"));
const cutClip = z
  .object({
    key: id, takeId: id, name: text(200), scene: id.nullable(), videoKey: fileIn("clips"), posterKey: fileIn("posters").nullable(), length: seconds, in: seconds, out: seconds, join: z.enum(["cut", "fade", "black"]), volume: z.number().min(0).max(2),
    subs: z.array(z.object({ key: id, text: z.string().max(200), from: seconds, to: seconds })).max(60), speech: z.array(span).max(400), tint: z.tuple([z.number(), z.number(), z.number()]),
  })
  .refine((c) => c.out > c.in && c.out <= c.length + 0.05);
const cutShape = z.object({
  clips: z.array(cutClip).max(150),
  sounds: z.array(z.object({ key: id, name: text(120), fileKey: fileIn("sounds"), length: seconds, at: seconds, to: seconds.optional(), volume: z.number().min(0).max(2), duck: z.boolean(), loop: z.boolean(), beats: z.array(seconds).max(4000) })).max(60),
  subs: z.enum(["clean", "strong", "boxed", "off"]), match: z.boolean(), grain: z.number().int().min(0).max(20), endFade: z.boolean(), ratio: z.enum(["9:16", "16:9", "1:1"]),
});
export const saveCut = async (episodeId: string, edit: Cut) => act(() => finish.saveCut(id.parse(episodeId), cutShape.parse(edit)));
export const assembleCut = async (episodeId: string) => act(() => finish.assemble(id.parse(episodeId)));
export const clipOf = async (takeId: string) => act(async () => ({ clips: [await finish.clipOf(id.parse(takeId))] }));
/** Starts making the episode and returns at once; the page follows how far it is. */
export const makeEpisode = async (episodeId: string, edit: Cut) =>
  act(async () => {
    await finish.saveCut(id.parse(episodeId), cutShape.parse(edit));
    const row = await finish.claim(episodeId);
    after(() => finish.finish(row));
  });

// ── Sounds, voices, sharpening ─────────────────────────────
const soundAsk = z.object({ use: z.enum(["theme", "place", "effect", "music"]), name: text(120).min(1), prompt: text(2000).min(5), seconds: z.number().int().min(1).max(240), seriesId: id.nullable(), assetId: id.nullable() });
export const makeSound = async (v: z.infer<typeof soundAsk>) =>
  act(async () => {
    const s = soundAsk.parse(v);
    await addWork(s.name, { kind: "sound", ...s });
    return { message: "On its way. It appears here when it is ready." };
  });
export const removeSound = async (sid: string) => act(() => sounds.removeSound(id.parse(sid)));
const clipsOnly = z.object({ clips: z.array(cutClip).max(150) });
/** Orders the sounds an episode still misses. */
export const makeSounds = async (episodeId: string, edit: Pick<Cut, "clips">) =>
  act(async () => {
    const n = await sounds.makeMissing(id.parse(episodeId), clipsOnly.parse({ clips: edit.clips }));
    return { message: n ? `${n} ${n === 1 ? "sound is" : "sounds are"} being made` : "Nothing is missing" };
  });
/** The sounds that are ready, at their places in the episode. */
export const placeSounds = async (episodeId: string, edit: Pick<Cut, "clips">) =>
  act(async () => {
    const s = await sounds.soundOf(id.parse(episodeId), clipsOnly.parse({ clips: edit.clips }));
    return { sounds: s.sounds, message: `${s.sounds.length} of ${s.total} sounds placed` };
  });
export const replaceVoices = async (takeId: string, title: string) => act(async () => { await addWork(text(120).parse(title), { kind: "voice", takeId: id.parse(takeId) }); return { message: "The voices are being replaced. The clip changes here when it is ready." }; });
export const sharpenClips = async (list: { takeId: string; name: string }[]) =>
  act(async () => {
    const all = z.array(z.object({ takeId: id, name: text(120) })).min(1).max(150).parse(list);
    for (const c of new Map(all.map((x) => [x.takeId, x])).values()) await addWork(c.name, { kind: "sharpen", takeId: c.takeId });
    return { message: "The clips are being sharpened. The next finished episode uses them." };
  });
export const removeWork = async (wid: string) => act(async () => void (await (await getDb()).delete(schema.work).where(and(eq(schema.work.id, id.parse(wid)), inArray(schema.work.state, ["waiting", "failed", "done"])))));
export const saveComfy = async (v: Comfy | null) => act(() => storeComfy(v && z.object({ name: text(60).min(1), endpoint: z.string().trim().regex(/^[a-z0-9-]{4,60}$/i), usdPerSecond: z.number().min(0).max(0.02), workflow: z.string().min(2).max(2_000_000) }).parse(v)));

// ── Subtitles and delivery ─────────────────────────────────
export const timeSubtitles = async (edit: Pick<Cut, "clips">) =>
  act(async () => {
    const r = await timeWords(clipsOnly.parse({ clips: edit.clips }).clips);
    return { clips: r.clips, message: r.exact ? `Subtitles of ${r.exact} ${r.exact === 1 ? "clip" : "clips"} follow the spoken words` : "No clip could be matched. The timing stays as it was." };
  });
export const translateSubtitles = async (episodeId: string) => act(async () => { await translateAll(id.parse(episodeId)); return { message: "All languages are ready" }; });
export const saveLanguages = async (list: string[]) => act(() => storeLanguages(z.array(z.string().trim().max(12)).max(60).parse(list)));
export const saveSite = async (seasonId: string, site: string) => act(async () => void (await (await getDb()).update(schema.season).set({ site: z.string().trim().toLowerCase().regex(/^[a-z0-9_-]{1,80}$/).parse(site.trim().replace(/^.*\//, "")) }).where(eq(schema.season.id, id.parse(seasonId)))));
export const sendToSite = async (episodeId: string) => act(async () => { const r = await deliver(id.parse(episodeId)); return { message: `${r.replaced ? "The draft was replaced" : "Sent as a draft"}, with subtitles in ${r.languages.length} ${r.languages.length === 1 ? "language" : "languages"}` }; });

// ── Autopilot ──────────────────────────────────────────────
const pilotPlan = z.object({ model: z.string(), budget: z.number().min(0).max(200), sound: z.boolean(), sharpen: z.boolean(), languages: z.boolean(), send: z.boolean(), opening: z.boolean() });
export const startPilot = async (episodeIds: string[], plan: z.infer<typeof pilotPlan>) => act(async () => { const p = pilotPlan.parse(plan); getModel(p.model); await pilots.startPilot(z.array(id).min(1).max(100).parse(episodeIds), p); });
export const stopPilot = async (episodeId?: string) => act(() => pilots.stopPilot(episodeId && id.parse(episodeId)));
export const resumePilot = async (episodeId: string, budget?: number) => act(() => pilots.resumePilot(id.parse(episodeId), budget === undefined ? undefined : z.number().min(0).max(200).parse(budget)));

export const pauseAll = async (paused: boolean) => act(async () => void (await (await getDb()).update(schema.shot).set({ paused }).where(eq(schema.shot.status, "waiting"))));
export const pauseShot = async (shotId: string, paused: boolean) => act(async () => void (await (await getDb()).update(schema.shot).set({ paused }).where(eq(schema.shot.id, id.parse(shotId)))));
/** Stops following a shot. A clip already being made at the service is still charged there. */
export const stopShot = async (shotId: string) =>
  act(async () => {
    const db = await getDb();
    const [take] = await db.select({ jobId: schema.take.jobId, model: schema.take.model }).from(schema.take).innerJoin(schema.shot, eq(schema.shot.takeId, schema.take.id)).where(and(eq(schema.shot.id, id.parse(shotId)), eq(schema.shot.status, "rendering")));
    await db.update(schema.shot).set({ status: "stopped", note: "Stopped by you", finishedAt: new Date() }).where(and(eq(schema.shot.id, id.parse(shotId)), inArray(schema.shot.status, ["waiting", "sending", "rendering", "checking"])));
    if (take?.jobId) await adapterFor(getModel(take.model)).release?.(take.jobId);
  });
export const retryShot = async (shotId: string, prompt?: string) =>
  act(async () => {
    const more = prompt === undefined ? {} : { prompt: text(4000).min(5).parse(prompt) };
    await (await getDb()).update(schema.shot).set({ ...more, status: "waiting", paused: false, note: "", nextAt: new Date(), lockedUntil: null, finishedAt: null, maxTries: sql`${schema.shot.tries} + 1` }).where(and(eq(schema.shot.id, id.parse(shotId)), inArray(schema.shot.status, ["done", "needs_you", "failed", "stopped"])));
  });
export const acceptShot = async (shotId: string) => act(async () => void (await (await getDb()).update(schema.shot).set({ status: "done", note: "Accepted by you" }).where(and(eq(schema.shot.id, id.parse(shotId)), eq(schema.shot.status, "needs_you"), sql`${schema.shot.takeId} is not null`))));
