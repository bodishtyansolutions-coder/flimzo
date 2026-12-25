import sharp from "sharp";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { eq } from "drizzle-orm";
import ffmpegPath from "ffmpeg-static";
import { autoSubs, checkCut, cues, EMPTY_CUT, lengthOf, matchColour, onBeat, pieces, splitLine, spokenIn, tighten, timeline, toSrt, toXml, type Cut, type CutClip } from "../src/lib/cut";
import { beatsOf, RATE, speechOf } from "../src/lib/sound";

const clip = (more: Partial<CutClip> = {}): CutClip => ({ key: "k", takeId: "t", name: "Scene 1, 1", scene: null, videoKey: "clips/a.mp4", posterKey: null, length: 5, in: 0, out: 5, join: "cut", volume: 1, subs: [], speech: [], tint: [90, 90, 90], ...more });

test("dissolves overlap, and the pieces add up to the episode", () => {
  const clips = [clip(), clip({ join: "fade", in: 1 }), clip({ join: "black", out: 2 }), clip({ join: "fade", out: 0.9 })];
  const { starts, total } = timeline(clips);
  assert.equal(starts[1], 4.5);
  assert.equal(starts[2], 8.5);
  const sum = pieces(clips).reduce((n, p) => n + (p.kind === "mix" ? p.seconds : p.to - p.from), 0);
  assert.ok(Math.abs(sum - total) < 1e-6, `${sum} ${total}`);
  assert.ok(pieces(clips).every((p) => p.kind === "mix" || p.to > p.from));
});

test("subtitles use the script's words over the moments of speech", () => {
  assert.deepEqual(spokenIn('Camera: Close\nVlad says: "You came back."\nIlinca says: "He said "no", twice."'), ["You came back.", 'He said "no", twice.']);
  assert.ok(splitLine("I have waited six hundred years for you, and you arrive with a camera and a question.").every((l) => l.length <= 40));
  const subs = autoSubs(["You came back.", "I never left this house."], [[1, 2], [3, 4.5]], 6, String);
  assert.equal(subs[0].from, 1);
  assert.ok(subs[1].from >= 1.8 && subs.at(-1)!.to <= 6);
  assert.ok(subs.every((s, i) => s.to > s.from && (!i || subs[i - 1].to <= s.from + 0.001)));
  const cut: Cut = { ...EMPTY_CUT, clips: [clip(), clip({ in: 1, subs })] };
  assert.equal(cues(cut)[0].from, 5);
  assert.match(toSrt(cut), /^1\n00:00:05,000 --> /);
});

test("tightening keeps the words and the pauses between them", () => {
  const [a, b] = tighten([clip({ length: 8, out: 8, speech: [[2, 3], [5, 6]] }), clip()]);
  assert.ok(a.in <= 1.75 && a.in > 1.6 && a.out >= 6.4 - 0.03 && a.out < 6.5);
  assert.deepEqual([b.in, b.out], [0, 5]);
});

test("cuts move to the beat, but never into a word", () => {
  const sound = { key: "s", name: "m", fileKey: "sounds/a.mp3", length: 60, at: 0, volume: 1, duck: true, loop: false, beats: [4.8, 9.7] };
  const free = onBeat([clip(), clip(), clip()], sound);
  assert.equal(free.moved, 2);
  assert.ok(Math.abs(timeline(free.clips).starts[1] - 4.8) < 0.03);
  assert.equal(onBeat([clip({ speech: [[4.5, 5]] }), clip()], sound).moved, 0);
});

test("colour is matched inside a scene only, and gently", () => {
  const [a, b, c, d] = matchColour([clip({ scene: "1", takeId: "a" }), clip({ scene: "1", takeId: "b" }), clip({ scene: "1", takeId: "c", tint: [150, 90, 60] }), clip({ scene: "2", takeId: "d", tint: [200, 20, 20] })]);
  assert.ok(a.every((x) => Math.abs(x - 1) < 0.05) && b[0] === a[0]);
  assert.ok(c[0] < 0.95 && c[2] > 1.05 && c.every((x) => x >= 0.85 && x <= 1.18));
  assert.deepEqual(d, [1, 1, 1]);
});

test("the edit is checked for cut words, slow openings and fast subtitles", () => {
  const found = checkCut({ ...EMPTY_CUT, clips: [clip({ length: 9, out: 9 }), clip({ out: 2, speech: [[1, 3]], subs: [{ key: "x", text: "Far too many words for this little time", from: 1, to: 1.5 }] })] }).map((f) => f.text).join("\n");
  assert.match(found, /first shot runs 9/);
  assert.match(found, /ends in the middle of a word/);
  assert.match(found, /too fast to read/);
});

test("the file for editing programs is valid and escaped", () => {
  const xml = toXml({ ...EMPTY_CUT, clips: [clip({ name: "A & B" }), clip({ join: "fade" })] }, "Kiss <1>", (k) => `file://localhost/${k}`);
  assert.match(xml, /A &amp; B/);
  assert.match(xml, /Kiss &lt;1&gt;/);
  assert.equal(xml.match(/<pathurl>/g)!.length, 1);
  assert.match(xml, /<start>108<\/start><end>228<\/end>/);
});

test("speech and beats are found in sound", () => {
  const x = new Float32Array(RATE * 12);
  for (let i = 0; i < x.length; i++) {
    const t = i / RATE;
    x[i] = 0.001 * Math.sin(i * 1.7);
    if ((t > 2 && t < 4) || (t > 6 && t < 7)) x[i] += 0.2 * Math.sin(t * 900);
  }
  const speech = speechOf(x);
  assert.equal(speech.length, 2);
  assert.ok(Math.abs(speech[0][0] - 2) < 0.1 && Math.abs(speech[1][1] - 7) < 0.1);
  const drum = new Float32Array(RATE * 10);
  for (let b = 0.5; b < 10; b += 0.5) for (let i = 0; i < 2000; i++) drum[Math.round(b * RATE) + i] = Math.sin(i * 0.05) * Math.exp(-i / 400) || 0;
  const beats = beatsOf(drum);
  assert.ok(beats.length >= 16);
  assert.ok(beats.every((b) => Math.abs(b * 2 - Math.round(b * 2)) < 0.08));
});

// ── The finished file ──────────────────────────────────────
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "studio-cut-"));
process.env.STUDIO_DATA_DIR = dir;
delete process.env.DATABASE_URL;
delete process.env.SUPABASE_URL;
after(() => fs.rmSync(dir, { recursive: true, force: true }));
const ff = (...args: string[]) => execFileSync(ffmpegPath as unknown as string, ["-hide_banner", "-loglevel", "error", "-y", ...args]);
const make = (name: string, seconds: number, color: string, sound: string | null) => {
  const out = path.join(dir, name);
  ff("-f", "lavfi", "-i", `testsrc2=s=480x854:r=30:d=${seconds},drawbox=c=${color}@0.7:t=fill`, ...(sound ? ["-f", "lavfi", "-i", sound, "-shortest"] : []), "-t", String(seconds), "-pix_fmt", "yuv420p", out);
  return fs.readFileSync(out);
};
let finish: typeof import("../src/lib/finish");
let db: typeof import("../src/lib/db");
before(async () => {
  finish = await import("../src/lib/finish");
  db = await import("../src/lib/db");
});

test("an episode goes from finished shots to one file", { timeout: 180_000 }, async () => {
  const { getDb, newId, schema } = db;
  const { save, load } = await import("../src/lib/storage");
  const d = await getDb();
  const [season] = await d.select().from(schema.season).limit(1);
  const episodeId = newId("ep");
  await d.insert(schema.episode).values({ id: episodeId, seasonId: season.id, number: 199, title: "t" });
  await d.insert(schema.scene).values({ id: "scn_t", episodeId, number: 1 });
  await d.insert(schema.batch).values({ id: "bat_t", kind: "scene", title: "b", sceneId: "scn_t" });
  const voice = "aevalsrc='if(between(t,1,2.5),0.3*sin(900*t),0)':s=44100";
  const clips = [make("a.mp4", 4, "red", voice), make("b.mp4", 3, "blue", null), make("c.mp4", 3, "red", voice)];
  for (const [i, c] of clips.entries()) {
    await d.insert(schema.shot).values({ id: `shot_t${i}`, batchId: "bat_t", number: i + 1, prompt: 'Vlad says: "You came back to me."', model: "practice", seconds: 4, status: i === 1 ? "failed" : "done", takeId: `take_t${i}` });
    await d.insert(schema.take).values({ id: `take_t${i}`, shotId: `shot_t${i}`, number: 1, model: "practice", status: "good", videoKey: await save(`clips/take_t${i}.mp4`, c) });
  }
  const put = await finish.assemble(episodeId);
  assert.equal(put.clips.length, 2);
  assert.match(put.message, /scene 1, shot 2/);
  assert.equal(put.clips[0].speech.length, 1);
  assert.ok(put.clips[0].subs[0].from >= 0.9 && put.clips[0].subs[0].from <= 1.1);

  const silent = await finish.clipOf("take_t1");
  ff("-f", "lavfi", "-i", "sine=f=220:d=30", path.join(dir, "m.mp3"));
  const music = await finish.addSound("Theme.mp3", fs.readFileSync(path.join(dir, "m.mp3")));
  assert.equal(music.duck, true);
  await assert.rejects(finish.addSound("x.mp3", Buffer.from("not a sound")), /not a sound/);
  const edit: Cut = { ...EMPTY_CUT, clips: [put.clips[0], { ...silent, join: "fade" }, { ...put.clips[1], join: "black", in: 0.5 }], sounds: [music], grain: 4 };
  await finish.saveCut(episodeId, edit);
  const row = await finish.claim(episodeId);
  await assert.rejects(finish.claim(episodeId), /already being made/);
  await finish.finish(row);
  const done = (await finish.getCut(episodeId))!;
  assert.equal(done.state, "idle", done.note);
  const file = await load(done.finished!.fileKey);
  const saved = path.join(dir, "episode.mp4");
  fs.writeFileSync(saved, file);
  if (process.env.KEEP_EPISODE) fs.copyFileSync(saved, process.env.KEEP_EPISODE);
  const { total } = timeline(edit.clips);
  const seen = await finish.look(file);
  assert.equal(Math.round(seen.length * 24), Math.round(total * 24)); // to the frame, on every version of ffmpeg
  assert.match(spawnSync(ffmpegPath as unknown as string, ["-i", saved]).stderr.toString(), /1080x1920.* 24 fps/);
  assert.ok(Math.abs(total - (4 + 3 + 2.5 - 0.5)) < 0.1 && lengthOf(edit.clips[2]) > 2.4);
  assert.ok(done.finished!.loudness! > -16 && done.finished!.loudness! < -12.5, String(done.finished!.loudness));
  await d.delete(schema.episode).where(eq(schema.episode.id, episodeId));
});

test("subtitles use the font that ships with the studio", async () => {
  // a font that is not found is replaced by the system's own, without an error
  const width = async (font: string, fontfile?: string) => (await sharp({ text: { text: "You came back to me.", font: `${font} 54`, fontfile, dpi: 72, rgba: true } }).png().toBuffer({ resolveWithObject: true })).info.width;
  const file = path.join(process.cwd(), "assets", "Geist-SemiBold.ttf");
  const drawn = await finish.subtitle("You came back to me.", "clean", 1080, 1920);
  const ours = await width("Geist SemiBold", file);
  assert.equal(drawn.width - 2 * Math.round(54 * 0.6), ours);
  assert.notEqual(ours, await width("Helvetica"));
  assert.notEqual(ours, await width("No Such Font"));
});
