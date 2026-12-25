import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { eq } from "drizzle-orm";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "studio-test-"));
process.env.STUDIO_DATA_DIR = dir;
process.env.PRACTICE_MS = "50";
delete process.env.DATABASE_URL;
delete process.env.SUPABASE_URL;

type All = { db: typeof import("../src/lib/db"); engine: typeof import("../src/lib/engine"); settings: typeof import("../src/lib/settings"); connections: typeof import("../src/lib/connections") };
let m: All;
const realFetch = globalThis.fetch;
before(async () => {
  m = { db: await import("../src/lib/db"), engine: await import("../src/lib/engine"), settings: await import("../src/lib/settings"), connections: await import("../src/lib/connections") };
});
after(() => {
  globalThis.fetch = realFetch;
  fs.rmSync(dir, { recursive: true, force: true });
});

async function addShot(model: string, more = {}) {
  const { getDb, newId, schema } = m.db;
  const db = await getDb();
  const batchId = newId("bat");
  const id = newId("shot");
  await db.insert(schema.batch).values({ id: batchId, kind: "test", title: "t" });
  await db.insert(schema.shot).values({ id, batchId, number: 1, prompt: "A quiet street at night.", model, seconds: 4, ...more });
  return id;
}
async function get(id: string) {
  const { getDb, schema } = m.db;
  return (await (await getDb()).select().from(schema.shot).where(eq(schema.shot.id, id)))[0];
}
/** Makes the shot due now and moves production one step. */
async function step(id: string) {
  const { getDb, schema } = m.db;
  await (await getDb()).update(schema.shot).set({ nextAt: new Date(0) }).where(eq(schema.shot.id, id));
  await m.engine.tick();
  return get(id);
}
async function park(id: string) {
  const { getDb, schema } = m.db;
  await (await getDb()).update(schema.shot).set({ status: "stopped" }).where(eq(schema.shot.id, id));
}

test("the story is there on first start", async () => {
  const db = await m.db.getDb();
  assert.equal((await db.select().from(m.db.schema.season)).length, 5);
  assert.ok((await db.select().from(m.db.schema.asset)).length >= 16);
});

test("a practice shot goes from waiting to done and costs nothing", async () => {
  const id = await addShot("practice");
  assert.equal((await step(id)).status, "rendering");
  await new Promise((r) => setTimeout(r, 80));
  const s = await step(id);
  assert.equal(s.status, "done", s.note);
  const db = await m.db.getDb();
  const [t] = await db.select().from(m.db.schema.take).where(eq(m.db.schema.take.id, s.takeId!));
  assert.ok(t.videoKey && t.posterKey);
  assert.equal(await m.settings.spentToday(db), 0);
});

test("nothing paid is sent while paid services are off, or past the daily limit", async () => {
  let calls = 0;
  globalThis.fetch = async () => (calls++, new Response("{}"));
  const id = await addShot("muse-video-2");
  let s = await step(id);
  assert.equal(s.status, "waiting");
  assert.match(s.note, /switched off/);
  await m.settings.saveLimits({ paidOn: true, dayUsd: 0.3, tries: 3, faceMin: 0.45 });
  s = await step(id); // 4 s at $0.08 is $0.32
  assert.match(s.note, /limit of \$0\.30/);
  assert.equal(calls, 0);
  assert.equal(s.tries, 0);
  await park(id);
});

test("two bookings at once cannot pass the limit together", async () => {
  await m.settings.saveLimits({ paidOn: true, dayUsd: 0.5, tries: 3, faceMin: 0.45 });
  const r = await Promise.all([1, 2, 3].map(() => m.settings.book({ provider: "meta", kind: "video", usd: 0.3 })));
  const ok = r.flatMap((x) => ("id" in x ? [x.id] : []));
  assert.equal(ok.length, 1);
  await m.settings.unbook(ok[0]);
});

test("a broken connection while sending is never sent twice", async () => {
  await m.settings.saveLimits({ paidOn: true, dayUsd: 10, tries: 3, faceMin: 0.45 });
  await m.connections.saveKey("meta", "test-key-123456");
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    throw new TypeError("fetch failed");
  };
  const id = await addShot("muse-video-2");
  assert.equal((await step(id)).status, "failed");
  await step(id);
  assert.equal(calls, 1);
  assert.ok((await m.settings.spentToday(await m.db.getDb())) > 0, "it may have been charged, so it stays counted");
});

test("a clear refusal costs nothing, and a busy service does not use up a try", async () => {
  const db = await m.db.getDb();
  const spent = await m.settings.spentToday(db);
  globalThis.fetch = async () => Response.json({ error: { message: "bad request" } }, { status: 400 });
  const refused = await addShot("muse-video-2");
  assert.equal((await step(refused)).status, "failed");
  globalThis.fetch = async () => Response.json({ error: { message: "slow down" } }, { status: 429 });
  const busy = await addShot("muse-video-2");
  const s = await step(busy);
  assert.equal(s.status, "waiting");
  assert.equal(s.tries, 0);
  assert.equal(await m.settings.spentToday(db), spent);
  await park(busy);
});

test("a shot interrupted while sending is handed over, not sent again", async () => {
  let calls = 0;
  globalThis.fetch = async () => (calls++, new Response("{}"));
  const id = await addShot("muse-video-2", { status: "sending" });
  assert.equal((await step(id)).status, "failed");
  assert.equal(calls, 0);
});

test("a shot waits while its character is not locked", async () => {
  const db = await m.db.getDb();
  const [a] = await db.select().from(m.db.schema.asset).limit(1);
  const id = await addShot("practice", { assetIds: [a.id] });
  const s = await step(id);
  assert.equal(s.status, "waiting");
  assert.match(s.note, /^Lock /);
});

test("HappyWan is sent, followed and downloaded, and the key only goes to OpenRouter", async () => {
  await m.settings.saveLimits({ paidOn: true, dayUsd: 10, tries: 1, faceMin: 0.45 });
  await m.connections.saveKey("openrouter", "test-key-openrouter");
  const clip = await (await import("../src/lib/video")).practiceClip(null, 2, false);
  const sent: Record<string, unknown>[] = [];
  let link = "https://elsewhere.example/clip.mp4";
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    assert.ok(url.startsWith("https://openrouter.ai/"), url);
    if (init?.method === "POST") {
      sent.push(JSON.parse(String(init.body)));
      return Response.json({ id: "job1", status: "pending" }, { status: 202 });
    }
    if (url.endsWith("/videos/job1")) return Response.json({ id: "job1", status: "completed", unsigned_urls: [link] });
    return new Response(new Uint8Array(clip));
  };
  const id = await addShot("happywan", { maxTries: 1 });
  assert.equal((await step(id)).status, "rendering");
  const { model, duration, resolution, aspect_ratio } = sent[0];
  assert.deepEqual({ model, duration, resolution, aspect_ratio }, { model: "alibaba/happywan", duration: 4, resolution: "720p", aspect_ratio: "9:16" });
  assert.equal((await step(id)).status, "rendering"); // a link to another site is not followed
  link = "https://openrouter.ai/api/v1/videos/job1/content?index=0";
  const s = await step(id);
  assert.equal(s.status, "done", s.note);
  assert.equal(sent.length, 1);
});

test("a shot from Create sends its look and pictures, and its end can start the next one", async () => {
  const { save } = await import("../src/lib/storage");
  const { default: sharp } = await import("sharp");
  const { endOf, getLibrary, removeUpload } = await import("../src/lib/library");
  const jpg = await sharp({ create: { width: 480, height: 854, channels: 3, background: "#803010" } }).jpeg().toBuffer();
  await save("pictures/look.jpg", jpg);
  const clip = await (await import("../src/lib/video")).practiceClip(jpg, 2, false);
  let body: { prompt?: string; input_references?: unknown[]; generate_audio?: boolean } = {};
  globalThis.fetch = async (input, init) => {
    if (init?.method === "POST") return (body = JSON.parse(String(init.body))), Response.json({ id: "job2" });
    if (String(input).endsWith("/job2")) return Response.json({ status: "completed", unsigned_urls: ["https://openrouter.ai/api/v1/videos/job2/content?index=0"] });
    return new Response(new Uint8Array(clip));
  };
  const id = await addShot("happywan", { maxTries: 1, direction: { genre: "noir", sound: "off" }, pictures: [{ fileKey: "pictures/look.jpg", name: "x", use: "look" }] });
  await step(id);
  assert.match(body.prompt!, /film noir/);
  assert.match(body.prompt!, /mood from Image 1/);
  assert.equal(body.input_references?.length, 1);
  assert.equal(body.generate_audio, false);
  const s = await step(id);
  assert.equal(s.status, "done", s.note);
  const { id: pic, picture } = await endOf(s.takeId!);
  assert.equal(picture.use, "start");
  const inside = (await getLibrary()).pictures.find((p) => p.id === pic)!;
  assert.equal(inside.source, "frame");
  await removeUpload(pic);
  assert.ok(!(await getLibrary()).pictures.some((p) => p.id === pic));
});

test("pictures are booked one by one, and a refused one costs nothing", async () => {
  const { makeStills, getLibrary } = await import("../src/lib/library");
  const db = await m.db.getDb();
  const spent = await m.settings.spentToday(db);
  const { default: sharp } = await import("sharp");
  const b64 = (await sharp({ create: { width: 540, height: 960, channels: 3, background: "#222" } }).png().toBuffer()).toString("base64");
  let n = 0;
  globalThis.fetch = async (_url, init) => {
    assert.match(String(init?.body), /horror film/);
    return ++n === 2 ? Response.json({ error: { message: "no" } }, { status: 400 }) : Response.json({ data: [{ b64_json: b64 }] });
  };
  const r = await makeStills({ prompt: "An empty hall.", ratio: "9:16", count: 3, seriesId: null, assetIds: [], direction: { genre: "horror", move: "push-in" }, pictures: [] });
  assert.match(r.message, /^2 of 3/);
  assert.ok(Math.abs((await m.settings.spentToday(db)) - spent - 0.02) < 1e-9);
  assert.equal((await getLibrary()).pictures.filter((p) => p.source === "made").length, 2);
});

test("a suggested look can only use options the studio knows", async () => {
  const { chooseLook } = await import("../src/lib/assistant");
  await m.connections.saveKey("deepseek", "test-key-deepseek");
  globalThis.fetch = async () => Response.json({ choices: [{ message: { content: JSON.stringify({ genre: "noir", lens: "made-up", palette: "candle", lighting: "moon", extra: 5 }) } }] });
  const d = await chooseLook("He waits in the dark.", "");
  assert.deepEqual([d.genre, d.lens, d.palette?.name, d.lighting?.name], ["noir", undefined, "Candle hall", "Moon through the room"]);
});

test("a shot waits for the earlier one it has to match, and passes over a failed one", async () => {
  const { getDb, schema } = m.db;
  const db = await getDb();
  await db.insert(schema.batch).values({ id: "bat_match", kind: "scene", title: "s" });
  const rows = [1, 2, 3].map((number) => ({ id: `shot_m${number}`, batchId: "bat_match", number, prompt: "Camera: Wide\nRain on the glass.", model: "practice", seconds: 2, remember: true }));
  await db.insert(schema.shot).values(rows);
  const second = await step("shot_m2");
  assert.equal(second.status, "waiting");
  assert.match(second.note, /Waits for shot 1/);
  for (let i = 0; i < 40 && (await get("shot_m1")).status !== "done"; i++) { await step("shot_m1"); await new Promise((r) => setTimeout(r, 60)); }
  await step("shot_m2");
  const sent = await get("shot_m2");
  const [one] = await db.select().from(schema.take).where(eq(schema.take.id, (await get("shot_m1")).takeId!));
  assert.deepEqual(sent.earlier, [{ shot: 1, fileKey: one.posterKey, sameCamera: true }]);
  await db.update(schema.shot).set({ status: "failed" }).where(eq(schema.shot.id, "shot_m2"));
  await step("shot_m3");
  assert.deepEqual((await get("shot_m3")).earlier.map((e) => e.shot), [1]);
  await park("shot_m3");
});
