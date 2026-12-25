import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { eq } from "drizzle-orm";
import { recipeFor, setIn, suitsBlender } from "../src/lib/recipe";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "studio-blender-"));
process.env.STUDIO_DATA_DIR = dir;
delete process.env.DATABASE_URL;
delete process.env.SUPABASE_URL;

/** Stands in for Blender: reads the same job file and writes the same pictures and progress. */
const stand = path.join(dir, "blender");
fs.writeFileSync(stand, `#!/usr/bin/env node
const fs = require("fs"), path = require("path");
if (process.argv.includes("--version")) { console.log("Blender 5.3.1"); process.exit(0); }
const job = JSON.parse(fs.readFileSync(process.argv.at(-1), "utf8"));
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAFklEQVR4nGMQUHAgCTGMahjVMHw1AABdFXABE8iY/gAAAABJRU5ErkJggg==", "base64");
const frames = job.stills ? 1 : job.seconds * job.fps;
const say = (more) => fs.writeFileSync(path.join(job.out, "progress.json"), JSON.stringify({ at: Date.now(), pid: process.pid, frames, stage: "Rendering", done: 0, ...more }));
if (job.recipe.seed === 13) process.exit(3); // a crash without a word
say({});
setTimeout(() => {
  for (let i = 1; i <= frames; i++) fs.writeFileSync(path.join(job.out, String(i).padStart(4, "0") + ".png"), png);
  say({ stage: "Done", done: frames, finished: true });
}, job.recipe.seed === 7 ? 60000 : 1500);
`, { mode: 0o755 });
process.env.BLENDER_PATH = stand;

let db: typeof import("../src/lib/db");
let engine: typeof import("../src/lib/engine");
let blender: typeof import("../src/lib/blender");
const realFetch = globalThis.fetch;
before(async () => {
  globalThis.fetch = async () => { throw new Error("offline"); }; // no free surfaces: the render must go on without them
  db = await import("../src/lib/db");
  engine = await import("../src/lib/engine");
  blender = await import("../src/lib/blender");
});
after(() => {
  globalThis.fetch = realFetch;
  fs.rmSync(dir, { recursive: true, force: true });
});

const castle = "Camera: Aerial shot, flies over the walls\nTime: Night\nThe castle in heavy snow, bats leaving the tower.";

test("a shot of a place becomes a recipe", () => {
  const r = recipeFor(castle, null)!;
  assert.equal(r.set, "castle");
  assert.equal(r.weather, "snow");
  assert.deepEqual(r.effects, ["bats"]);
  assert.equal(r.view.move, "fly-over");
  assert.equal(recipeFor("Time: Dawn\nA ship on the sea", null)?.time, "dawn");
  assert.equal(recipeFor("A plate of soup", null), null);
  assert.equal(setIn("Valerius Boardroom"), "office");
  assert.equal(recipeFor(castle.replace(/^Camera.*$/m, ""), null, { move: "orbit-left", frame: "detail", focal: "85" })?.view.move, "orbit");
});

test("only empty places go to Blender", () => {
  const shot = { prompt: castle, characterIds: [] as string[] };
  assert.ok(suitsBlender(shot, null));
  assert.equal(suitsBlender({ ...shot, characterIds: ["vlad"] }, null), null);
  assert.equal(suitsBlender({ ...shot, prompt: `${castle}\nA voice says: "Run."` }, null), null);
  assert.equal(suitsBlender({ ...shot, prompt: `${castle}\nA guard falls from the wall.` }, null), null);
  // a place with its own pictures would look different in Blender
  assert.equal(suitsBlender(shot, { recipe: null }), null);
  assert.equal(suitsBlender(shot, { recipe: { set: "forest", seed: 4 } })?.set, "forest");
});

async function shotWith(seed: number, number = 1) {
  const d = await db.getDb();
  const batchId = db.newId("bat");
  const id = db.newId("shot");
  await d.insert(db.schema.batch).values({ id: batchId, kind: "scene", title: "t" });
  await d.insert(db.schema.shot).values({ id, batchId, number, prompt: castle, model: "blender", seconds: 2, recipe: { ...recipeFor(castle, null)!, seed } });
  return id;
}
const get = async (id: string) => (await (await db.getDb()).select().from(db.schema.shot).where(eq(db.schema.shot.id, id)))[0];
async function step(id: string) {
  await (await db.getDb()).update(db.schema.shot).set({ nextAt: new Date(0) }).where(eq(db.schema.shot.id, id));
  await engine.tick();
  return get(id);
}
const until = async (id: string, status: string) => {
  for (let i = 0; i < 100; i++) {
    const s = await step(id);
    if (s.status === status) return s;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`Never became ${status}: ${JSON.stringify(await get(id))}`);
};

test("Blender films a shot for free, one at a time, and cleans up", async () => {
  const a = await shotWith(1);
  const begun = await step(a);
  assert.equal(begun.status, "rendering", begun.note);
  const b = await shotWith(2);
  const waits = await step(b);
  assert.equal(waits.status, "waiting");
  assert.match(waits.note, /busy/);
  assert.equal(waits.tries, 0);
  const s = await until(a, "done");
  const [take] = await (await db.getDb()).select().from(db.schema.take).where(eq(db.schema.take.id, s.takeId!));
  assert.equal(take.usd, 0);
  assert.ok(take.videoKey && take.posterKey);
  assert.equal((await until(b, "done")).status, "done");
  assert.deepEqual(fs.readdirSync(path.join(dir, "blender-jobs")), []);
});

test("a render that keeps crashing ends with a clear message", async () => {
  const s = await until(await shotWith(13), "failed");
  assert.match(s.note, /stopped three times/);
});

test("stopping ends the program", async () => {
  await blender.startRender("bl_long", { recipe: { ...recipeFor(castle, null)!, seed: 7 }, seconds: 2, ratio: "9:16" });
  assert.deepEqual(await blender.working(), ["bl_long"]);
  await blender.stopRender("bl_long");
  await new Promise((r) => setTimeout(r, 200));
  assert.deepEqual(await blender.working(), []);
});
