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
