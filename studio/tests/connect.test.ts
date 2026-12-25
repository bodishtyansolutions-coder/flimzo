import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, beforeEach, test } from "node:test";
import { eq } from "drizzle-orm";
import type { WorkInput } from "../src/lib/db/schema";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "studio-connect-"));
process.env.STUDIO_DATA_DIR = dir;
process.env.PRACTICE_MS = "50";
process.env.BLENDER_PATH = "/nonexistent"; // a real Blender on this computer would start real renders
delete process.env.DATABASE_URL;
delete process.env.SUPABASE_URL;

let d: typeof import("../src/lib/db"), work: typeof import("../src/lib/work"), settings: typeof import("../src/lib/settings"), engine: typeof import("../src/lib/engine");
let pilot: typeof import("../src/lib/pilot"), fin: typeof import("../src/lib/finish"), tr: typeof import("../src/lib/translate"), del: typeof import("../src/lib/deliver"), comfy: typeof import("../src/lib/comfy"), sounds: typeof import("../src/lib/sounds");
let words: typeof import("../src/lib/words"), lang: typeof import("../src/lib/languages");
let clip: Buffer, tone: Buffer;
const realFetch = globalThis.fetch;
const paid = { paidOn: true, dayUsd: 10, tries: 1, faceMin: 0.45 };
before(async () => {
  d = await import("../src/lib/db"); work = await import("../src/lib/work"); settings = await import("../src/lib/settings"); engine = await import("../src/lib/engine");
  pilot = await import("../src/lib/pilot"); fin = await import("../src/lib/finish"); tr = await import("../src/lib/translate"); del = await import("../src/lib/deliver"); comfy = await import("../src/lib/comfy"); sounds = await import("../src/lib/sounds");
  words = await import("../src/lib/words"); lang = await import("../src/lib/languages");
  const { saveKey } = await import("../src/lib/connections");
  for (const p of ["wavespeed", "fish", "deepseek", "flimza", "runpod"] as const) await saveKey(p, `test-key-${p}-0123456789`);
  const { ffmpeg, inTemp } = await import("../src/lib/video");
  // a filmed stand-in with someone talking from 0.5 to 2 seconds
  clip = await inTemp(async (t) => { const f = path.join(t, "c.mp4"); await ffmpeg(["-f", "lavfi", "-i", "testsrc=size=360x640:rate=24:duration=4", "-f", "lavfi", "-i", "sine=frequency=300:duration=4", "-af", "volume='between(t,0.5,2)':eval=frame", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-shortest", f]); return fs.readFileSync(f); });
  tone = await inTemp(async (t) => { const f = path.join(t, "a.mp3"); await ffmpeg(["-f", "lavfi", "-i", "sine=frequency=220:duration=1", "-ar", "44100", f]); return fs.readFileSync(f); });
});
beforeEach(() => settings.saveLimits(paid));
after(() => { globalThis.fetch = realFetch; fs.rmSync(dir, { recursive: true, force: true }); });

type Sent = { url: string; method: string; body: unknown };
/** Stands in for every service. The first matching answer wins; anything unexpected fails the test. */
function services(answers: [RegExp, (s: Sent) => unknown][]) {
  const sent: Sent[] = [];
  globalThis.fetch = async (u, init) => {
    const s: Sent = { url: String(u), method: init?.method ?? "GET", body: typeof init?.body === "string" ? JSON.parse(init.body) : init?.body };
    sent.push(s);
    const hit = answers.find(([r]) => r.test(s.url));
    if (!hit) throw new Error(`Nobody answers ${s.url}`);
    const a = hit[1](s);
    return a instanceof Response ? a : Buffer.isBuffer(a) ? new Response(new Uint8Array(a)) : Response.json(a);
  };
  return sent;
}
const wave = (file: () => Buffer): [RegExp, (s: Sent) => unknown][] => [
  [/media\/uploads/, () => ({ data: { upload: { method: "PUT", url: "https://put.test/x", headers: {} }, download_url: "https://get.test/in" } })],
  [/put\.test/, () => new Response(null)],
  [/predictions\/j1\/result/, () => ({ data: { status: "completed", outputs: ["https://get.test/out"] } })],
  [/get\.test\/out/, () => file()],
  [/api\.wavespeed\.ai/, () => ({ data: { id: "j1" } })],
];
async function workUntilDone(id: string) {
  const db = await d.getDb();
  for (let i = 0; i < 6; i++) {
    await db.update(d.schema.work).set({ nextAt: new Date(0) }).where(eq(d.schema.work.id, id));
    await work.tickWork();
    const [w] = await db.select().from(d.schema.work).where(eq(d.schema.work.id, id));
    if (["done", "failed"].includes(w.state) || (w.state === "waiting" && w.note)) return w;
  }
  throw new Error("the work never ended");
}
const spent = async () => settings.spentToday(await d.getDb());
async function filmed(prompt: string, assetIds: string[] = [], sceneId?: string) {
  const db = await d.getDb();
  const { save } = await import("../src/lib/storage");
  const [batchId, shotId, takeId] = [d.newId("bat"), d.newId("shot"), d.newId("take")];
  const videoKey = await save(`clips/${takeId}.mp4`, clip);
  await db.insert(d.schema.batch).values({ id: batchId, kind: "scene", title: "t", sceneId });
  await db.insert(d.schema.shot).values({ id: shotId, batchId, number: 1, prompt, model: "muse-video-2", seconds: 4, assetIds, status: "done", takeId });
  await db.insert(d.schema.take).values({ id: takeId, shotId, number: 1, model: "muse-video-2", status: "good", videoKey, finishedAt: new Date() });
  return { shotId, takeId };
}
async function newEpisode(number: number, lines: { kind: "action" | "dialogue"; text: string; characterId?: string }[]) {
  const db = await d.getDb();
  const id = d.newId("ep");
  await db.insert(d.schema.episode).values({ id, seasonId: "sea_dracula_1", number, title: `Episode ${number}`, outline: "o" });
  await db.insert(d.schema.scene).values({ id: `${id}_s`, episodeId: id, number: 1, title: "s", lines });
  return id;
}

const effect: WorkInput = { kind: "sound", use: "effect", name: "Door", prompt: "A heavy door closes.", seconds: 1, seriesId: null, assetId: null };
test("a sound is made once, paid once, and kept in the library", async () => {
  const sent = services(wave(() => tone));
  const before = await spent();
  const id = await work.addWork("Door", effect);
  assert.equal(await work.addWork("Door", effect), id, "the same order is not placed twice");
  assert.equal((await workUntilDone(id)).state, "done");
  assert.equal(sent.filter((s) => s.url.includes("stable-audio-3")).length, 1);
  assert.ok(Math.abs((await spent()) - before - 0.0206) < 1e-9);
  assert.ok((await sounds.librarySounds()).some((s) => s.name === "Door" && s.length > 0.9));
});

test("with paid services off, or the daily limit reached, nothing is sent", async () => {
  await settings.saveLimits({ ...paid, paidOn: false });
  const sent = services([]);
  const w = await workUntilDone(await work.addWork("Rain", { ...effect, name: "Rain", prompt: "Rain on glass." }));
  assert.equal(w.state, "waiting");
  assert.match(w.note, /switched off/);
  await settings.saveLimits({ ...paid, dayUsd: 0.001 });
  assert.match((await workUntilDone(w.id)).note, /limit/);
  assert.equal(sent.length, 0);
  await (await d.getDb()).delete(d.schema.work).where(eq(d.schema.work.id, w.id));
});

test("a refused sound costs nothing, a broken connection is never repeated", async () => {
  const before = await spent();
  services([[/wavespeed/, () => Response.json({ message: "Not allowed" }, { status: 400 })]]);
  assert.equal((await workUntilDone(await work.addWork("A", { ...effect, prompt: "Sound one" }))).state, "failed");
  assert.equal(await spent(), before);
  services([[/wavespeed/, () => { throw new Error("reset"); }]]);
  const w = await workUntilDone(await work.addWork("B", { ...effect, prompt: "Sound two" }));
  assert.match(w.note, /not sent again/);
  assert.ok((await spent()) > before);
});

test("sharpening keeps the original and fills the sharp copy", async () => {
  const { takeId } = await filmed("A street.");
  services(wave(() => clip));
  assert.equal((await workUntilDone(await work.addWork("x", { kind: "sharpen", takeId }))).state, "done");
  const [t] = await (await d.getDb()).select().from(d.schema.take).where(eq(d.schema.take.id, takeId));
  assert.ok(t.sharpKey && t.videoKey && t.sharpKey !== t.videoKey);
});

test("locked voices: the voice is learned once, the lips follow, and the first clip stays", async () => {
  const db = await d.getDb();
  const [vlad] = await db.select().from(d.schema.asset).where(eq(d.schema.asset.name, "Vlad")).limit(1).then(async (r) => (r.length ? r : db.select().from(d.schema.asset).where(eq(d.schema.asset.type, "character")).limit(1)));
  const { save } = await import("../src/lib/storage");
  await db.update(d.schema.asset).set({ voiceKey: await save("voices/v.mp3", tone) }).where(eq(d.schema.asset.id, vlad.id));
  const { shotId, takeId } = await filmed(`Night.\n${vlad.name} says: "Come in."`, [vlad.id]);
  const fish: [RegExp, (s: Sent) => unknown][] = [[/fish\.audio\/model/, () => ({ _id: "voice1" })], [/fish\.audio\/v1\/tts/, () => tone]];
  const sent = services([...fish, ...wave(() => clip)]);
  const w = await workUntilDone(await work.addWork("x", { kind: "voice", takeId }));
  assert.equal(w.state, "done", w.note);
  assert.deepEqual((sent.find((s) => s.url.includes("/v1/tts"))!.body as { reference_id: string }).reference_id, "voice1");
  const [shot] = await db.select().from(d.schema.shot).where(eq(d.schema.shot.id, shotId));
  assert.notEqual(shot.takeId, takeId);
  assert.equal((await db.select().from(d.schema.take).where(eq(d.schema.take.shotId, shotId))).length, 2);
  const again = services([...fish, ...wave(() => clip)]);
  await workUntilDone(await work.addWork("x", { kind: "voice", takeId: shot.takeId! }));
  assert.ok(!again.some((s) => s.url.endsWith("/model")), "the voice is not learned again");
});

test("exact timing takes the words from the script and the moments from the listening", () => {
  const heard = [["I", 0.5, 0.6], ["am", 0.6, 0.8], ["lad", 0.8, 1.2], ["Valerius.", 1.2, 1.9], ["Come", 3, 3.2], ["in.", 3.2, 3.5]].map(([text, from, to]) => ({ text, from, to }) as { text: string; from: number; to: number });
  const subs = words.exactSubs(["I am Vlad Valerius.", "Come in."], heard, 5, (i) => `k${i}`)!;
  assert.deepEqual(subs.map((s) => s.text), ["I am Vlad Valerius.", "Come in."]);
  assert.ok(Math.abs(subs[0].from - 0.45) < 0.01 && Math.abs(subs[1].from - 2.95) < 0.01);
  assert.ok(subs[0].to <= subs[1].from && subs[1].to <= 5);
  assert.equal(words.exactSubs(["Something else entirely was said"], heard, 5, String), null);
});

test("subtitle files: two lines at most, safe characters, and no file with a missing line", () => {
  const cues = [{ from: 0, to: 1.5, text: "You & I <know> that this house was never really ours" }, { from: 3661.25, to: 3662, text: "Go" }];
  const vtt = lang.toVtt(cues, "en")!;
  assert.ok(vtt.startsWith("WEBVTT\n\n00:00:00.000 --> 00:00:01.500\n"));
  assert.match(vtt, /You &amp; I &lt;know&gt; that .*\n.*ours/);
  assert.match(vtt, /01:01:01\.250 --> 01:01:02\.000/);
  assert.equal(lang.toVtt(cues, "es", { Go: "Vete" }), null);
  assert.equal(lang.twoLines("この家は本当に私たちのものではなかったのです", "ja").split("\n").length, 2);
});

test("ComfyUI: placeholders are filled, numbers stay numbers, and a wrong file is refused", () => {
  const w = JSON.stringify({ "1": { class_type: "T", inputs: { text: "film, {{prompt}}", w: "{{width}}" } } });
  assert.deepEqual(comfy.fill(w, { prompt: 'He says: "no"', width: 720 })["1"].inputs, { text: 'film, He says: "no"', w: 720 });
  assert.throws(() => comfy.readWorkflow('{"nodes":[]}'), /Export/);
  assert.throws(() => comfy.readWorkflow('{"1":{"class_type":"T","inputs":{}}}'), /prompt/);
});

test("ComfyUI on RunPod: the clip comes back and the real time is what is booked", async () => {
  await comfy.saveComfy({ name: "Mine", endpoint: "abcd1234", usdPerSecond: 0.001, workflow: JSON.stringify({ "1": { class_type: "T", inputs: { text: "{{prompt}}" } } }) });
  const db = await d.getDb();
  await db.insert(d.schema.batch).values({ id: "bat_c", kind: "test", title: "t" });
  await db.insert(d.schema.shot).values({ id: "shot_c", batchId: "bat_c", number: 1, prompt: "A quiet street.", model: "comfy", seconds: 4 });
  services([[/abcd1234\/run$/, () => ({ id: "r1" })], [/status\/r1/, () => ({ status: "COMPLETED", executionTime: 42_000, output: { images: [{ filename: "a.mp4", type: "base64", data: clip.toString("base64") }] } })]]);
  const before = await spent();
  for (let i = 0; i < 4; i++) { await db.update(d.schema.shot).set({ nextAt: new Date(0) }).where(eq(d.schema.shot.id, "shot_c")); await engine.tick(); }
  const [s] = await db.select().from(d.schema.shot).where(eq(d.schema.shot.id, "shot_c"));
  assert.equal(s.status, "done", s.note);
  assert.ok(Math.abs((await spent()) - before - 0.042) < 1e-6);
});

/** Runs Autopilot, the filming and the sounds until the episode rests. */
async function fly(id: string, rounds = 60) {
  const db = await d.getDb();
  for (let i = 0; i < rounds; i++) {
    await db.update(d.schema.pilot).set({ nextAt: new Date(0) }).where(eq(d.schema.pilot.episodeId, id));
    await db.update(d.schema.shot).set({ nextAt: new Date(0) });
    await pilot.tickPilot();
    await engine.tick();
    const [p] = await db.select().from(d.schema.pilot).where(eq(d.schema.pilot.episodeId, id));
    if (!["waiting", "working"].includes(p.state)) return p;
    await new Promise((r) => setTimeout(r, 30));
  }
  throw new Error("Autopilot never rested");
}
const plan = { model: "practice", budget: 5, sound: false, sharpen: false, languages: false, send: false, opening: false };

test("Autopilot goes from script to a finished, translated and delivered episode", async () => {
  const id = await newEpisode(91, [{ kind: "action", text: "A quiet street." }]);
  const db = await d.getDb();
  await pilot.startPilot([id], { ...plan });
  services([]);
  const p = await fly(id);
  assert.equal(p.state, "done", p.note);
  const row = (await fin.getCut(id))!;
  assert.ok(row.finished?.webKey && row.finished.posterKey);

  // the same episode in other languages
  await fin.saveCut(id, { ...row.edit, clips: row.edit.clips.map((c) => ({ ...c, subs: [{ key: "a", text: "Come in.", from: 0.2, to: 1.2 }] })) });
  await tr.saveLanguages(["es", "ja"]);
  let asked = 0;
  services([[/deepseek/, () => (asked++, { choices: [{ message: { content: JSON.stringify({ lines: ["Pasa."] }) } }], usage: { prompt_tokens: 10, completion_tokens: 10 } })]]);
  await tr.translateAll(id);
  await tr.translateAll(id);
  assert.equal(asked, 2, "a finished language is not paid for twice");

  // and to the site, as a draft
  await assert.rejects(del.deliver(id), /series on Flimza/);
  await db.update(d.schema.season).set({ site: "dracula" }).where(eq(d.schema.season.id, "sea_dracula_1"));
  const sent = services([
    [/studio\/uploads/, (s) => ({ files: (s.body as { files: { kind: string }[] }).files.map((f) => ({ kind: f.kind, uploadUrl: `https://put.test/${f.kind}`, method: "PUT", headers: {}, url: `https://media.test/${f.kind}` })) })],
    [/put\.test/, () => new Response(null)],
    [/studio\/episodes/, () => ({ ok: true, id: "e1", replaced: false, review: "/admin/studio/e1" })],
  ]);
  const r = await del.deliver(id);
  assert.match(r.review, /^https:.*\/admin\/studio\/e1$/);
  const body = sent.at(-1)!.body as { series: string; episode: number; video: string; thumbnail: string; subtitles: { lang: string; vtt: string }[] };
  assert.deepEqual(Object.keys(body).sort(), ["description", "episode", "seconds", "series", "subtitles", "thumbnail", "title", "video"]);
  assert.deepEqual(body.subtitles.map((s) => s.lang).sort(), ["en", "es", "ja"]);
  assert.match(body.subtitles.find((s) => s.lang === "es")!.vtt, /Pasa\./);
  assert.equal(sent.filter((s) => s.method === "PUT").length, 2);
  services([[/studio\/uploads/, () => Response.json({ error: "That episode is already published" }, { status: 409 })]]);
  await assert.rejects(del.deliver(id), /already published/);
});

test("Autopilot asks before it goes over the budget, and sends nothing", async () => {
  const id = await newEpisode(92, [{ kind: "action", text: "A quiet street." }]);
  const { saveKey } = await import("../src/lib/connections");
  await saveKey("meta", "test-key-meta-0123456789");
  const sent = services([]);
  await pilot.startPilot([id], { ...plan, model: "muse-video-2", budget: 0.05 });
  const p = await fly(id);
  assert.equal(p.state, "needs_you");
  assert.match(p.note, /over the \$0\.05/);
  assert.equal(sent.length, 0);
});

test("Autopilot stops for a shot that failed, and a stopped episode stays stopped", async () => {
  const id = await newEpisode(93, [{ kind: "action", text: "A quiet street." }]);
  services([]);
  await pilot.startPilot([id], plan);
  await pilot.tickPilot();
  const db = await d.getDb();
  const [b] = await db.select().from(d.schema.batch).where(eq(d.schema.batch.sceneId, `${id}_s`));
  await db.update(d.schema.shot).set({ status: "failed" }).where(eq(d.schema.shot.batchId, b.id));
  assert.match((await fly(id)).note, /your look/);
  await pilot.stopPilot(id);
  await pilot.tickPilot();
  assert.equal((await db.select().from(d.schema.pilot).where(eq(d.schema.pilot.episodeId, id)))[0].state, "stopped");
});
