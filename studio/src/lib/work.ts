import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { getKey, needKey } from "./connections";
import { autoSubs } from "./cut";
import { getDb, newId, schema } from "./db";
import type { WorkInput } from "./db/schema";
import { examine, references } from "./engine";
import { addSound, look } from "./finish";
import { EFFECT_USD, lipsPrice, sharpPrice, songPrice, speechPrice } from "./prices";
import { call, download, get, ready, Refused, str } from "./providers";
import { book, unbook } from "./settings";
import { directed, placeLines, spokenBy } from "./spoken";
import { load, save, typeOf } from "./storage";
import { ffmpeg, inTemp, lengthOfFile } from "./video";

type Work = typeof schema.work.$inferSelect;
const later = (seconds: number) => new Date(Date.now() + seconds * 1000);

// ── WaveSpeed: many open models behind one key ─────────────
const WAVE = "https://api.wavespeed.ai/api/v3";
/** Their machines can't reach this computer, so files are handed over first. They delete them after 7 days. */
async function handOver(key: string, body: Buffer, name: string) {
  const data = get(await call(`${WAVE}/media/uploads`, key, { filename: name, size: body.length, content_type: typeOf(name) }), "data");
  const to = str(get(data, "upload", "url"));
  const url = str(get(data, "download_url"));
  if (!to.startsWith("https://") || !url.startsWith("https://")) throw new Error("WaveSpeed did not accept the file");
  const r = await fetch(to, { method: str(get(data, "upload", "method")) || "PUT", headers: (get(data, "upload", "headers") ?? {}) as Record<string, string>, body: new Uint8Array(body), signal: AbortSignal.timeout(300_000) });
  if (!r.ok) throw new Error(`Handing the file to WaveSpeed failed (${r.status})`);
  return url;
}
async function waveStart(key: string, model: string, input: object) {
  const id = str(get(await call(`${WAVE}/${model}`, key, input), "data", "id"));
  if (!id) throw new Error("The service did not return a job number");
  return id;
}
async function waveCheck(id: string): Promise<{ state: "running" } | { state: "done"; file: Buffer } | { state: "failed"; message: string }> {
  const data = get(await call(`${WAVE}/predictions/${encodeURIComponent(id)}/result`, await needKey("wavespeed")), "data");
  const status = str(get(data, "status"));
  if (status === "completed") {
    const url = str(get(data, "outputs", 0));
    if (!url.startsWith("https://")) throw new Error("The finished file has no download link");
    return { state: "done", file: await download(url) };
  }
  if (["failed", "cancelled", "timeout", "deleted"].includes(status)) return { state: "failed", message: str(get(data, "error")) || "The service could not make this" };
  return { state: "running" };
}

// ── Google: music ──────────────────────────────────────────
async function song(key: string, prompt: string): Promise<Buffer> {
  const r = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", { method: "POST", headers: { "x-goog-api-key": key, "content-type": "application/json" }, body: JSON.stringify({ model: "lyria-4", input: prompt }), signal: AbortSignal.timeout(280_000), cache: "no-store" });
  const data: unknown = await r.json().catch(() => null);
  if (!r.ok) {
    const said = str(get(data, "error", "message")) || `Error ${r.status}`;
    if (r.status < 500) throw new Refused(r.status === 429 ? "Google is busy or the limit is reached" : said, r.status === 429);
    throw new Error(said);
  }
  for (const step of (get(data, "steps") ?? []) as unknown[])
    for (const block of (get(step, "content") ?? []) as unknown[])
      if (get(block, "type") === "audio" && str(get(block, "data"))) return Buffer.from(str(get(block, "data")), "base64");
  throw new Refused("Google made no music for this text. Describe it differently.", false);
}

// ── Fish Audio: the locked voices ──────────────────────────
const FISH = "https://api.fish.audio";
async function voiceOf(key: string, a: { id: string; name: string; voiceKey: string | null; voiceModel: string | null }) {
  if (a.voiceModel) return a.voiceModel;
  if (!a.voiceKey) throw new Error(`${a.name} has no voice sample yet. Add one on their page.`);
  const form = new FormData();
  for (const [k, v] of Object.entries({ type: "tts", title: `studio ${a.id}`, train_mode: "fast", visibility: "private" })) form.set(k, v);
  form.append("voices", new Blob([new Uint8Array(await load(a.voiceKey))], { type: typeOf(a.voiceKey) }), path.basename(a.voiceKey));
  const r = await fetch(`${FISH}/model`, { method: "POST", headers: { authorization: `Bearer ${key}` }, body: form, signal: AbortSignal.timeout(120_000) });
  const id = str(get(await r.json().catch(() => null), "_id"));
  if (!r.ok || !id) throw new Error(`Fish Audio could not learn the voice of ${a.name} (${r.status})`);
  await (await getDb()).update(schema.asset).set({ voiceModel: id }).where(eq(schema.asset.id, a.id));
  return id;
}
async function speak(key: string, voice: string, text: string) {
  const r = await fetch(`${FISH}/v1/tts`, { method: "POST", headers: { authorization: `Bearer ${key}`, "content-type": "application/json", model: "drama-3" }, body: JSON.stringify({ text, reference_id: voice, format: "mp3", mp3_bitrate: 192, latency: "normal" }), signal: AbortSignal.timeout(120_000) });
  if (!r.ok) {
    const plain = r.status === 401 ? "Fish Audio did not accept the key" : r.status === 402 ? "The Fish Audio account has no credit left" : r.status === 429 ? "Fish Audio is busy" : `Fish Audio answered with error ${r.status}`;
    if (r.status < 500) throw new Refused(plain, r.status === 429);
    throw new Error(plain);
  }
  return Buffer.from(await r.arrayBuffer());
}

/** Every line of a clip in the locked voices, on one track as long as the clip. */
async function voiceTrack(takeId: string) {
  const db = await getDb();
  const { take, shot } = await clipAndShot(takeId);
  const lines = spokenBy(shot.prompt);
  if (!lines.length) throw new Error("Nobody speaks in this clip");
  const people = (await db.select().from(schema.asset).where(inArray(schema.asset.id, shot.assetIds))).filter((a) => a.type === "character");
  const key = await needKey("fish");
  const voices = new Map<string, string>();
  for (const who of new Set(lines.map((l) => l.who))) {
    const person = people.find((p) => p.name === who);
    if (!person) throw new Error(`"${who}" is not one of the characters in this clip`);
    voices.set(who, await voiceOf(key, person));
  }
  const usd = speechPrice(lines.map(directed).join(""));
  const booking = await book({ provider: "fish", kind: "voice", usd, takeId });
  if ("stop" in booking) throw new Refused(booking.stop, true);
  const spoken: Buffer[] = [];
  try {
    for (const l of lines) spoken.push(await speak(key, voices.get(l.who)!, directed(l)));
  } catch (e) {
    if (e instanceof Refused && !spoken.length) await unbook(booking.id);
    throw e;
  }
  const { length, speech } = await look(await load(take.videoKey!));
  // where each line began in the clip as it was filmed
  const subs = lines.map((l) => l.text);
  const old = autoSubs(subs, speech, length, String);
  let part = 0;
  const wanted = lines.map((l) => {
    const from = old[part]?.from ?? 0;
    let left = l.text.replace(/\s/g, "").length;
    while (left > 0 && old[part]) left -= old[part++].text.replace(/\s/g, "").length;
    return from;
  });
  const track = await inTemp(async (dir) => {
    const files = await Promise.all(spoken.map(async (b, i) => {
      const file = path.join(dir, `${i}.mp3`);
      await fs.writeFile(file, b);
      return file;
    }));
    const lengths: number[] = [];
    for (const f of files) lengths.push(await soundLength(f, dir));
    const plan = placeLines(wanted, lengths, length);
    if (!plan) throw new Error("The new lines are too long for this clip. Shorten the text or make the shot longer.");
    const out = path.join(dir, "track.wav");
    const graph = files.map((_, i) => `[${i}:a:0]aresample=48000,atempo=${plan.speed},adelay=${Math.round(plan.at[i] * 1000)}:all=1[a${i}]`).join(";");
    await ffmpeg([...files.flatMap((f) => ["-i", f]), "-filter_complex", `${graph};${files.map((_, i) => `[a${i}]`).join("")}amix=inputs=${files.length}:normalize=0,apad=whole_dur=${length}[a]`, "-map", "[a]", "-t", String(length), "-ac", "1", "-ar", "48000", out]);
    return fs.readFile(out);
  });
  return { track, length, usd };
}
async function soundLength(file: string, dir: string) {
  const raw = path.join(dir, "raw.f32");
  await ffmpeg(["-i", file, "-ac", "1", "-ar", "8000", "-f", "f32le", raw]);
  return (await fs.stat(raw)).size / 4 / 8000;
}

async function clipAndShot(takeId: string) {
  const [row] = await (await getDb()).select({ take: schema.take, shot: schema.shot }).from(schema.take).innerJoin(schema.shot, eq(schema.shot.id, schema.take.shotId)).where(eq(schema.take.id, takeId));
  if (!row?.take.videoKey) throw new Error("This clip is no longer there");
  return row;
}
const secondsOf = (key: string) => inTemp(async (dir) => {
  const file = path.join(dir, "in.mp4");
  await fs.writeFile(file, await load(key));
  return (await lengthOfFile(file)).seconds;
});

// ── The queue ──────────────────────────────────────────────
/** Adds work, unless the same is already on its way. */
export async function addWork(title: string, input: WorkInput) {
  const db = await getDb();
  const same = await db.select().from(schema.work).where(and(inArray(schema.work.state, ["waiting", "sending", "working"]), sql`${schema.work.input} = ${JSON.stringify(input)}::jsonb`));
  if (same.length) return same[0].id;
  const id = newId("wrk");
  await db.insert(schema.work).values({ id, kind: input.kind, title, input });
  return id;
}

/** What a piece of work will cost at most, for the button. */
export const musicFrom = async () => ((await getKey("google").catch(() => null)) ? ("google" as const) : ("wavespeed" as const));

async function update(id: string, set: Partial<Work>) {
  await (await getDb()).update(schema.work).set({ lockedUntil: null, ...set }).where(eq(schema.work.id, id));
}

/** Books, sends, and remembers the job number. A crash in between never sends it twice. */
async function sendOnce(w: Work, provider: string, usd: number, send: () => Promise<string | null>) {
  const booking = await book({ provider, kind: w.kind, usd });
  if ("stop" in booking) return update(w.id, { note: booking.stop, nextAt: later(30) });
  await (await getDb()).update(schema.work).set({ state: "sending", usd: w.usd + usd, note: "" }).where(eq(schema.work.id, w.id));
  try {
    const jobId = await send();
    if (jobId) await update(w.id, { state: "working", jobId, nextAt: later(3) });
  } catch (e) {
    if (e instanceof Refused) {
      await unbook(booking.id);
      return update(w.id, e.retry ? { state: "waiting", usd: w.usd, note: `${e.message}. Trying again soon.`, nextAt: later(60) } : { state: "failed", usd: w.usd, note: e.message, finishedAt: new Date() });
    }
    console.error("work", w.id, e);
    await update(w.id, { state: "failed", note: "The connection broke while sending. It may have been charged, so it was not sent again.", finishedAt: new Date() });
  }
}

async function begin(w: Work) {
  const i = w.input;
  if (i.kind === "sound") {
    if (i.use === "effect" || i.use === "place") {
      const key = await needKey("wavespeed");
      return sendOnce(w, "wavespeed", EFFECT_USD, () => waveStart(key, "stability-ai/stable-audio-3/text-to-audio", { prompt: i.prompt, duration: i.seconds, output_format: "mp3", ...(i.use === "place" ? { negative_prompt: "music, melody, speech, voices" } : { negative_prompt: "music, speech" }) }));
    }
    const from = await musicFrom();
    const key = await needKey(from);
    if (from === "wavespeed") return sendOnce(w, from, songPrice(i.seconds, false), () => waveStart(key, "wavespeed-ai/ace-step-1.5", { tags: i.prompt.slice(0, 900), lyrics: "[instrumental]", duration: Math.min(240, Math.max(5, i.seconds)) }));
    return sendOnce(w, from, songPrice(i.seconds, true), async () => {
      await keepSound(w, await song(key, i.prompt));
      return null;
    });
  }
  const key = await needKey("wavespeed");
  const { take } = await clipAndShot(i.takeId);
  if (i.kind === "sharpen") {
    const url = await handOver(key, await load(take.videoKey!), "clip.mp4");
    return sendOnce(w, "wavespeed", sharpPrice(await secondsOf(take.videoKey!)), () => waveStart(key, "wavespeed-ai/seedvr2/video", { video: url, target_resolution: "1080p" }));
  }
  let track: Buffer;
  let usd = w.usd;
  if (w.fileKey) track = await load(w.fileKey);
  else {
    const made = await voiceTrack(i.takeId);
    track = made.track;
    usd += made.usd;
    // kept, so that a problem with the lips does not pay for the voice again
    const fileKey = await save(`voices/${w.id}.wav`, track);
    await (await getDb()).update(schema.work).set({ fileKey, usd }).where(eq(schema.work.id, w.id));
  }
  const video = await ready(async () => handOver(key, await load(take.videoKey!), "clip.mp4"));
  const audio = await ready(() => handOver(key, track, "voice.wav"));
  return sendOnce({ ...w, usd }, "wavespeed", lipsPrice(await secondsOf(take.videoKey!)), () => waveStart(key, "wavespeed-ai/infinitetalk/video-to-video", { video, audio, resolution: "720p", prompt: "Keep the picture, the light and the movement exactly as they are." }));
}

async function keepSound(w: Work, body: Buffer) {
  if (w.input.kind !== "sound") return;
  const { fileKey, length, beats } = await addSound(w.input.name, body);
  await (await getDb()).insert(schema.sound).values({ id: newId("snd"), use: w.input.use, seriesId: w.input.seriesId, assetId: w.input.assetId, name: w.input.name, prompt: w.input.prompt, fileKey, length, beats });
  await update(w.id, { state: "done", note: "", finishedAt: new Date() });
}

async function follow(w: Work) {
  if (!w.jobId) return update(w.id, { state: "failed", note: "The job number was lost", finishedAt: new Date() });
  let p: Awaited<ReturnType<typeof waveCheck>>;
  try {
    p = await waveCheck(w.jobId);
  } catch (e) {
    if (Date.now() - w.createdAt.getTime() < 3 * 3600e3) return update(w.id, { note: `Can't reach the service: ${e instanceof Error ? e.message : "unknown"}`, nextAt: later(30) });
    return update(w.id, { state: "failed", note: "The service stopped answering", finishedAt: new Date() });
  }
  if (p.state === "running") return update(w.id, { note: "", nextAt: later(5) });
  if (p.state === "failed") return update(w.id, { state: "failed", note: p.message.slice(0, 300), finishedAt: new Date() });
  if (w.input.kind === "sound") return keepSound(w, p.file);
  const db = await getDb();
  const { take, shot } = await clipAndShot(w.input.takeId);
  if (w.input.kind === "sharpen") {
    const sharpKey = await save(`clips/${newId("hd")}.mp4`, p.file);
    await db.update(schema.take).set({ sharpKey }).where(eq(schema.take.id, take.id));
    return update(w.id, { state: "done", note: "", finishedAt: new Date() });
  }
  // the clip with the new voice is a try of its own, so the old one stays
  const people = (await references(db, shot.assetIds)).flatMap((r) => (r.type === "character" && r.face ? [{ assetId: r.id, name: r.name, face: r.face }] : []));
  const { poster, faces, faceScore } = await examine(p.file, people);
  const id = newId("take");
  const videoKey = await save(`clips/${id}.mp4`, p.file);
  const posterKey = await save(`posters/${id}.jpg`, poster);
  await db.transaction(async (tx) => {
    const [last] = await tx.select({ n: sql<number>`max(${schema.take.number})::int` }).from(schema.take).where(eq(schema.take.shotId, shot.id));
    await tx.insert(schema.take).values({ id, shotId: shot.id, number: Number(last.n) + 1, model: take.model, usd: w.usd, status: "good", progress: 100, videoKey, posterKey, faces, faceScore, finishedAt: new Date() });
    await tx.update(schema.shot).set({ takeId: id, note: "Voices replaced" }).where(and(eq(schema.shot.id, shot.id), inArray(schema.shot.status, ["done", "needs_you"])));
    await tx.update(schema.work).set({ state: "done", note: "", finishedAt: new Date(), lockedUntil: null }).where(eq(schema.work.id, w.id));
  });
}

/** Moves sounds, voices and sharpening one step forward. Safe to call from several places at once. */
export async function tickWork(limit = 3) {
  const db = await getDb();
  const due = db.select({ id: schema.work.id }).from(schema.work)
    .where(sql`${schema.work.state} in ('waiting','sending','working') and ${schema.work.nextAt} <= now() and (${schema.work.lockedUntil} is null or ${schema.work.lockedUntil} < now())`)
    .orderBy(asc(schema.work.nextAt)).limit(limit).for("update", { skipLocked: true });
  const rows = await db.update(schema.work).set({ lockedUntil: sql`now() + interval '10 minutes'` }).where(inArray(schema.work.id, due)).returning();
  await Promise.all(rows.map(async (w) => {
    try {
      if (w.state === "waiting") await begin(w);
      else if (w.state === "sending") await update(w.id, { state: "failed", note: "Interrupted while sending. It may have been charged, so it was not sent again.", finishedAt: new Date() });
      else await follow(w);
    } catch (e) {
      const message = e instanceof Error ? e.message : "Something went wrong";
      if (!(e instanceof Refused)) console.error("work", w.id, e);
      // a missing key or the daily limit can be fixed, so it waits; anything else is shown
      const waits = (e instanceof Refused && e.retry) || /^Add the .* key/.test(message);
      await update(w.id, waits ? { note: message, nextAt: later(30) } : { state: "failed", note: message, finishedAt: new Date() }).catch(() => {});
    }
  }));
  return rows.length;
}

export type WorkRow = { id: string; kind: string; title: string; state: string; note: string; usd: number };
export async function recentWork(): Promise<WorkRow[]> {
  const rows = await (await getDb()).select().from(schema.work).where(sql`${schema.work.state} not in ('done') and ${schema.work.createdAt} > now() - interval '3 days'`).orderBy(desc(schema.work.createdAt)).limit(40);
  return rows.map((w) => ({ id: w.id, kind: w.kind, title: w.title, state: w.state, note: w.note, usd: w.usd }));
}
