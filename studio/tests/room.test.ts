import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { asc, eq } from "drizzle-orm";
import type { Have } from "../src/lib/script-file";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "studio-room-"));
process.env.STUDIO_DATA_DIR = dir;
delete process.env.DATABASE_URL;
delete process.env.SUPABASE_URL;

let d: typeof import("../src/lib/db"), room: typeof import("../src/lib/room"), settings: typeof import("../src/lib/settings"), imp: typeof import("../src/lib/import"), file: typeof import("../src/lib/script-file");
const realFetch = globalThis.fetch;
before(async () => {
  d = await import("../src/lib/db");
  room = await import("../src/lib/room");
  settings = await import("../src/lib/settings");
  imp = await import("../src/lib/import");
  file = await import("../src/lib/script-file");
  await (await import("../src/lib/connections")).saveKey("deepseek", "test-key-deepseek");
  await settings.saveLimits({ paidOn: true, dayUsd: 10, tries: 3, faceMin: 0.45 });
});
after(() => {
  globalThis.fetch = realFetch;
  fs.rmSync(dir, { recursive: true, force: true });
});

const SEASON = "sea_dracula_1", SERIES = "ser_dracula";
const script = (line: string) => ({ hook: "She has a dead woman's face.", cliffhanger: "He says her name.", scenes: [{ title: "Office", location: "Valerius Tower, Vlad's office", time: "Night", lines: [{ kind: "camera", text: "Close-up" }, { kind: "dialogue", text: line, character: "Vlad" }] }] });
type Call = { role: "write" | "twist" | "continuity" | "critic"; text: string };
/** Stands in for the writing service. */
function service(answer: (c: Call, n: number) => unknown) {
  const calls: Call[] = [];
  globalThis.fetch = async (_u, init) => {
    const text = JSON.parse(String(init?.body)).messages[1].content as string;
    const role = text.includes("You are the twist checker") ? "twist" : text.includes("You are the continuity checker") ? "continuity" : text.includes("You are the tough critic") ? "critic" : "write";
    const c = { role, text } as Call;
    calls.push(c);
    const a = answer(c, calls.filter((x) => x.role === role).length);
    return a instanceof Response ? a : Response.json({ choices: [{ message: { content: JSON.stringify(a) } }], usage: { prompt_tokens: 1000, prompt_cache_hit_tokens: 0, completion_tokens: 1000 } });
  };
  return calls;
}
const read = (score: number, notes: object[] = []) => ({ score, verdict: "v", notes });
async function addEpisode(number: number) {
  const db = await d.getDb();
  const id = `ep_${number}`;
  await db.insert(d.schema.episode).values({ id, seasonId: SEASON, number, title: `E${number}`, outline: `Plan ${number}` });
  return id;
}
const row = async (id: string) => (await (await d.getDb()).select().from(d.schema.review).where(eq(d.schema.review.episodeId, id)))[0];
const lines = async (id: string) => (await (await d.getDb()).select().from(d.schema.scene).where(eq(d.schema.scene.episodeId, id)).orderBy(asc(d.schema.scene.number))).flatMap((s) => s.lines);
async function work(id: string) {
  const db = await d.getDb();
  for (let i = 0; i < 12 && (await row(id)).state === "working"; i++) {
    await db.update(d.schema.review).set({ nextAt: new Date(0) }).where(eq(d.schema.review.episodeId, id));
    await room.tickRoom();
  }
  return row(id);
}

test("an empty episode is written, read, rewritten, and the best version goes in", async () => {
  const id = await addEpisode(1);
  const calls = service((c, n) => (c.role === "write" ? script(`Version ${n}.`) : c.role === "continuity" ? { ...read(9), facts: ["Vlad has seen her face"] } : read(n === 1 ? 6 : 9, n === 1 ? [{ scene: 1, problem: `${c.role} problem`, fix: "Cut it", must: false }] : [])));
  await room.start([id], "improve");
  const r = await work(id);
  assert.equal(r.state, "done");
  assert.equal(calls.length, 8); // two versions, three readers each
  const second = calls.filter((c) => c.role === "write")[1].text;
  assert.match(second, /twist problem -> Cut it/);
  assert.match(second, /critic problem/);
  const l = await lines(id);
  assert.equal(l[1].text, "Version 2.");
  assert.equal(l[1].characterId, "ast_dracula_c1");
  assert.ok(Math.abs((await settings.spentToday(await d.getDb())) - 8 * 0.0015) < 1e-9); // what it cost, not what was booked
});

test("a given script stays until the new version is accepted, and can come back", async () => {
  const id = await addEpisode(2);
  await imp.importFile(SERIES, JSON.stringify([JSON.stringify({ episodes: [{ number: 2, title: "Two", outline: "Plan", cast: ["Ilona"], ...script("Mine.") }] })]), false);
  // the first rewrite is best, the second one is worse
  const calls = service((c, n) => (c.role === "write" ? script(`Rewrite ${n}.`) : read([5, 7, 4][n - 1])));
  await room.start([id], "improve");
  const r = await work(id);
  assert.equal(calls.length, 11);
  assert.match(calls[0].text, /known: Vlad has seen her face/);
  assert.match(calls[0].text, /HOW THE PREVIOUS EPISODE ENDS:[\s\S]*Version 2/);
  assert.equal((await lines(id))[1].text, "Mine.");
  assert.equal(r.best?.round, 2);
  assert.equal(room.brief(r)?.offer, true);
  assert.equal(room.brief(r)?.score, 5);
  await room.swap(id);
  assert.equal((await lines(id))[1].text, "Rewrite 1.");
  assert.equal(room.brief(await row(id))?.score, 7);
  await room.swap(id);
  assert.equal((await lines(id))[1].text, "Mine.");
  await room.swap(id);
  assert.equal((await lines(id))[1].text, "Rewrite 1.");
});

test("a failed reader is asked again without paying the others twice, and no credit means waiting", async () => {
  const calls = service((c, n) => (c.role === "critic" && n === 1 ? new Response("", { status: 500 }) : read(9)));
  await room.start(["ep_2"], "read");
  let r = await work("ep_2");
  assert.equal(r.state, "done");
  assert.deepEqual(calls.map((c) => c.role).sort(), ["continuity", "critic", "critic", "twist"]);
  service(() => new Response("", { status: 402 }));
  await room.start(["ep_2"], "read");
  await room.tickRoom();
  r = await row("ep_2");
  assert.equal(r.state, "working");
  assert.match(r.note, /no credit/);
  await room.stop(["ep_2"]);
  assert.equal(await room.tickRoom(), 0);
});

test("an answer that arrives after Stop changes nothing", async () => {
  const id = await addEpisode(3);
  service(() => script("Late."));
  const fake = globalThis.fetch;
  globalThis.fetch = async (...a) => { await room.stop([id]); return fake(...a); };
  await room.start([id], "improve");
  await room.tickRoom();
  assert.equal((await row(id)).state, "stopped");
  assert.equal((await lines(id)).length, 0);
});

test("scripts load with new names, renames and a way back, and never replace by surprise", async () => {
  const db = await d.getDb();
  const season = { season: 1, characters: [{ name: "Elena Petrescu", was: "Ilinca Petrescu" }], locations: [], episodes: [2, 4].map((number) => ({ number, title: `T${number}`, outline: "o", hook: "h", cliffhanger: "c", cast: ["Elena Petrescu"], scenes: [{ title: "s", location: "Harbour", time: "Dawn", lines: [{ kind: "dialogue", text: `New ${number}.`, character: "Guard" }] }] })) };
  const files = JSON.stringify([JSON.stringify(season)]);
  assert.match(await imp.importFile(SERIES, files, false), /^1 episode/);
  assert.equal((await lines("ep_2"))[1].text, "Rewrite 1.");
  const looks = await db.select().from(d.schema.asset).where(eq(d.schema.asset.seriesId, SERIES));
  assert.equal(looks.find((a) => a.id === "ast_dracula_c2")?.name, "Elena Petrescu");
  assert.ok(looks.some((a) => a.name === "Guard" && a.type === "character") && looks.some((a) => a.name === "Harbour" && a.type === "location"));
  await imp.importFile(SERIES, files, true);
  assert.equal((await db.select().from(d.schema.asset).where(eq(d.schema.asset.name, "Guard"))).length, 1);
  assert.equal((await lines("ep_2"))[0].text, "New 2.");
  await room.swap("ep_2");
  assert.equal((await lines("ep_2"))[1].text, "Rewrite 1.");
});

test("a wrong script file is explained in words", () => {
  const have: Have = { people: [], places: [], episodes: [], seasons: [1] };
  const bad = (x: unknown) => () => file.planImport([typeof x === "string" ? x : JSON.stringify(x)], have);
  assert.throws(bad("nope"), /not a script file/);
  assert.throws(bad({ episodes: [{ number: 1, title: "a", scenes: [{ lines: [{ kind: "song", text: "la" }] }] }] }), /episode 1, scene 1, line 1, kind: is not a known kind/);
  assert.throws(bad({ season: 9, episodes: [{ number: 1, title: "a" }] }), /Season 9 does not exist/);
  assert.throws(bad({ episodes: [{ number: 1, title: "a" }, { number: 1, title: "b" }] }), /twice/);
});
