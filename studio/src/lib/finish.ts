import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { and, asc, desc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import sharp, { type OverlayOptions } from "sharp";
import { autoSubs, checkCut, cues, EMPTY_CUT, FPS, frame, lengthOf, matchColour, pieces, SIZE, spokenIn, timeline, type Cut, type CutClip, type Finding, type Sound, type SubStyle } from "./cut";
import { getDb, newId, schema } from "./db";
import { beatsOf, RATE, speechOf } from "./sound";
import { drop, load, save } from "./storage";
import { ffmpeg, inTemp, lengthOfFile } from "./video";

// ── Reading clips and sounds ───────────────────────────────
async function listen(file: string, dir: string) {
  const out = path.join(dir, "listen.f32");
  await ffmpeg(["-i", file, "-map", "0:a:0", "-ac", "1", "-ar", String(RATE), "-f", "f32le", out], 5);
  const b = await fs.readFile(out);
  return new Float32Array(b.buffer, b.byteOffset, Math.floor(b.length / 4));
}

/** Length, where someone talks, and the average colour of a clip. */
export function look(video: Buffer) {
  return inTemp(async (dir) => {
    const file = path.join(dir, "in.mp4");
    await fs.writeFile(file, video);
    const { seconds, sound } = await lengthOfFile(file);
    if (!seconds) throw new Error("The clip could not be read");
    const dots = path.join(dir, "dots.rgb");
    await ffmpeg(["-i", file, "-map", "0:v:0", "-vf", "fps=2,scale=16:16:flags=area", "-pix_fmt", "rgb24", "-f", "rawvideo", dots]);
    const px = await fs.readFile(dots);
    const sum = [0, 0, 0];
    for (let i = 0; i < px.length; i++) sum[i % 3] += px[i];
    const tint = sum.map((s) => Math.round((s / Math.max(1, px.length / 3)) * 10) / 10) as [number, number, number];
    return { length: Math.floor(seconds * FPS + 0.01) / FPS, speech: sound ? speechOf(await listen(file, dir)) : [], tint };
  });
}

const SOUNDS = [
  { ext: "mp3", is: (b: Buffer) => b.subarray(0, 3).toString("latin1") === "ID3" || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0) },
  { ext: "wav", is: (b: Buffer) => b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WAVE" },
  { ext: "m4a", is: (b: Buffer) => b.subarray(4, 8).toString("latin1") === "ftyp" },
];
export async function addSound(name: string, body: Buffer): Promise<Sound> {
  const type = SOUNDS.find((s) => s.is(body));
  if (!type) throw new Error("This file is not a sound the studio can read. Use MP3, WAV or M4A.");
  const { length, beats } = await inTemp(async (dir) => {
    const file = path.join(dir, `in.${type.ext}`);
    await fs.writeFile(file, body);
    const x = await listen(file, dir).catch(() => {
      throw new Error("This sound could not be read");
    });
    return { length: Math.round((x.length / RATE) * 100) / 100, beats: beatsOf(x) };
  });
  if (length < 0.1) throw new Error("This sound is empty");
  const key = newId("snd");
  const fileKey = await save(`sounds/${key}.${type.ext}`, body);
  const long = length > 20; // music, not an effect
  return { key, name: name.replace(/\.[a-z0-9]+$/i, "").slice(0, 120) || "Sound", fileKey, length, at: 0, volume: long ? 0.5 : 1, duck: long, loop: false, beats };
}

// ── The edit ───────────────────────────────────────────────
type Found = { take: typeof schema.take.$inferSelect; prompt: string; number: number; title: string; sceneId: string | null };
async function clipFrom({ take, prompt, number, title, sceneId }: Found): Promise<CutClip> {
  const key = newId("cl");
  const { length, speech, tint } = await look(await load(take.videoKey!));
  return { key, takeId: take.id, name: `${title}, ${number}`, scene: sceneId, videoKey: take.videoKey!, posterKey: take.posterKey, length, in: 0, out: length, join: "cut", volume: 1, subs: autoSubs(spokenIn(prompt), speech, length, (i) => `${key}-${i}`), speech, tint };
}
const FOUND = { take: schema.take, prompt: schema.shot.prompt, number: schema.shot.number, title: schema.batch.title, sceneId: schema.batch.sceneId };

export async function clipOf(takeId: string) {
  const db = await getDb();
  const [f] = await db.select(FOUND).from(schema.take).innerJoin(schema.shot, eq(schema.shot.id, schema.take.shotId)).innerJoin(schema.batch, eq(schema.batch.id, schema.shot.batchId)).where(and(eq(schema.take.id, takeId), isNotNull(schema.take.videoKey)));
  if (!f) throw new Error("This clip is no longer there");
  return clipFrom(f);
}

/** The newest finished shots of every scene, in script order, and what is still missing. */
export async function assemble(episodeId: string) {
  const db = await getDb();
  const scenes = await db.select().from(schema.scene).where(eq(schema.scene.episodeId, episodeId)).orderBy(asc(schema.scene.number));
  const found: Found[] = [];
  let ratio: Cut["ratio"] = "9:16";
  const missing: string[] = [];
  for (const s of scenes) {
    const [batch] = await db.select().from(schema.batch).where(eq(schema.batch.sceneId, s.id)).orderBy(desc(schema.batch.createdAt)).limit(1);
    if (!batch) {
      missing.push(`scene ${s.number} was not filmed`);
      continue;
    }
    const shots = await db.select().from(schema.shot).where(eq(schema.shot.batchId, batch.id)).orderBy(asc(schema.shot.number));
    const takes = await db.select().from(schema.take).where(inArray(schema.take.shotId, shots.map((x) => x.id)));
    for (const shot of shots) {
      const take = shot.status === "done" ? takes.find((t) => t.id === shot.takeId && t.videoKey) : undefined;
      if (!take) missing.push(`scene ${s.number}, shot ${shot.number}`);
      else {
        if (!found.length) ratio = shot.ratio as Cut["ratio"];
        found.push({ take, prompt: shot.prompt, number: shot.number, title: `Scene ${s.number}`, sceneId: s.id });
      }
    }
  }
  if (!found.length) throw new Error("No shot of this episode is finished yet. Send a scene to production first.");
  const clips: CutClip[] = [];
  for (const f of found) clips.push(await clipFrom(f));
  return { clips, ratio, message: missing.length ? `Still missing: ${missing.join("; ")}` : `${clips.length} shots put in order` };
}

export async function getCut(episodeId: string) {
  const [row] = await (await getDb()).select().from(schema.cut).where(eq(schema.cut.episodeId, episodeId));
  const stuck = row?.state === "working" && Date.now() - (row.beatAt?.getTime() ?? 0) > QUIET;
  return row ? { ...row, edit: { ...EMPTY_CUT, ...row.edit }, ...(stuck ? { state: "failed" as const, note: "It was interrupted. Make it again." } : {}) } : null;
}
export async function saveCut(episodeId: string, edit: Cut) {
  await (await getDb()).insert(schema.cut).values({ episodeId, edit }).onConflictDoUpdate({ target: schema.cut.episodeId, set: { edit } });
}

// ── The finished file ──────────────────────────────────────
// without this, text on a Mac ignores the font file and comes out in Helvetica
process.env.PANGOCAIRO_BACKEND ??= "fontconfig";
const QUIET = 21 * 60_000; // longer than any single step may take
const PCM = ["-c:a", "pcm_s16le", "-ar", "48000", "-ac", "2"];
const LOOK: Record<Exclude<SubStyle, "off">, { font: string; file: string; size: number }> = {
  clean: { font: "Geist SemiBold", file: "Geist-SemiBold.ttf", size: 0.05 },
  strong: { font: "Geist Bold", file: "Geist-Bold.ttf", size: 0.074 },
  boxed: { font: "Geist SemiBold", file: "Geist-SemiBold.ttf", size: 0.046 },
};

/** One subtitle as a picture. The font ships with the studio, so it looks the same on every computer. */
export async function subtitle(text: string, style: Exclude<SubStyle, "off">, width: number, height: number) {
  const l = LOOK[style];
  const size = Math.round(Math.min(width, height) * l.size);
  const safe = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const words = await sharp({ text: { text: `<span foreground="white">${safe}</span>`, font: `${l.font} ${size}`, fontfile: path.join(process.cwd(), "assets", l.file), width: Math.round(width * 0.8), align: "centre", rgba: true, dpi: 72, wrap: "word" } }).png().toBuffer({ resolveWithObject: true });
  const pad = Math.round(size * (style === "boxed" ? 0.5 : 0.6));
  const w = words.info.width + pad * 2;
  const h = words.info.height + pad * 2;
  const layers: OverlayOptions[] = [];
  if (style === "boxed") layers.push({ input: Buffer.from(`<svg width="${w}" height="${h}"><rect width="${w}" height="${h}" rx="${Math.round(size * 0.35)}" fill="#000" fill-opacity=".72"/></svg>`) });
  else {
    // the letters' own shape, spread and softened, keeps white text readable on white walls
    const spread = async (sigma: number, gain: number) => {
      const alpha = await sharp({ create: { width: w, height: h, channels: 4, background: "#0000" } }).composite([{ input: words.data, left: pad, top: pad }]).png().toBuffer();
      const mask = await sharp(alpha).extractChannel(3).blur(sigma).linear(gain, 0).raw().toBuffer();
      const rgba = Buffer.alloc(w * h * 4);
      for (let i = 0; i < w * h; i++) rgba[i * 4 + 3] = mask[i];
      return sharp(rgba, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
    };
    layers.push({ input: await spread(size * 0.14, 0.9) }, { input: await spread(Math.max(0.8, size * 0.035), 2.6) });
  }
  layers.push({ input: words.data, left: pad, top: pad });
  return { png: await sharp({ create: { width: w, height: h, channels: 4, background: "#0000" } }).composite(layers).png().toBuffer(), width: w, height: h };
}

/** Makes the episode from its edit. Steps report how far they are, from 0 to 1. */
export async function render(cut: Cut, step: (done: number) => Promise<void>, sharp: Record<string, string> = {}): Promise<{ file: Buffer; web: Buffer; poster: Buffer; seconds: number; loudness: number | null; findings: Finding[] }> {
  const { clips } = cut;
  const [W, H] = SIZE[cut.ratio];
  const { total } = timeline(clips);
  const tints = cut.match ? matchColour(clips) : clips.map(() => [1, 1, 1]);
  return inTemp(async (dir) => {
    const at = (name: string) => path.join(dir, name);
    const sources = new Map<string, { file: string; sound: boolean }>();
    for (const c of clips) {
      if (sources.has(c.videoKey)) continue;
      const file = at(`src${sources.size}.mp4`);
      await fs.writeFile(file, await load(sharp[c.videoKey] ?? c.videoKey));
      sources.set(c.videoKey, { file, sound: (await lengthOfFile(file)).sound });
    }

    // 1. every piece at the same size, speed and colour
    const picture = (i: number, seconds: number) => {
      const [r, g, b] = tints[i];
      const n = Math.round(seconds * FPS);
      return `fps=${FPS},scale=${W}:${H}:force_original_aspect_ratio=increase:flags=lanczos,crop=${W}:${H},setsar=1${r === 1 && g === 1 && b === 1 ? "" : `,colorchannelmixer=rr=${r}:gg=${g}:bb=${b}`},tpad=stop_mode=clone:stop=${n},trim=end_frame=${n},setpts=PTS-STARTPTS,format=yuv420p`;
    };
    const voice = (i: number, seconds: number) => `aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,volume=${clips[i].volume},apad,atrim=end_sample=${Math.round(seconds * FPS) * (48000 / FPS)},asetpts=PTS-STARTPTS`;
    const input = (i: number, from: number) => {
      const s = sources.get(clips[i].videoKey)!;
      return { args: ["-ss", from.toFixed(4), "-i", s.file, ...(s.sound ? [] : ["-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo"])], count: s.sound ? 1 : 2, sound: s.sound };
    };
    const list = pieces(clips);
    for (const [n, p] of list.entries()) {
      // the exact number of frames, so that sound and picture stay together in every version of ffmpeg
      const frames = Math.round((p.kind === "clip" ? p.to - p.from : p.seconds) * FPS);
      const to = ["-r", String(FPS), "-frames:v", String(frames), "-c:v", "libx264", "-preset", "ultrafast", "-crf", "10", "-video_track_timescale", String(FPS * 512), ...PCM, at(`p${n}.mov`)];
      if (p.kind === "clip") {
        const seconds = p.to - p.from;
        const a = input(p.i, p.from);
        const fades = `${p.fadeIn ? `,fade=t=in:d=${p.fadeIn}` : ""}${p.fadeOut ? `,fade=t=out:st=${seconds - p.fadeOut}:d=${p.fadeOut}` : ""}`;
        // a few milliseconds of fade stop the click a hard cut makes
        const soft = `,afade=t=in:d=${p.fadeIn || 0.004},afade=t=out:st=${seconds - (p.fadeOut || 0.004)}:d=${p.fadeOut || 0.004}`;
        await ffmpeg([...a.args, "-filter_complex", `[0:v:0]${picture(p.i, seconds)}${fades}[v];[${a.sound ? 0 : 1}:a:0]${voice(p.i, seconds)}${soft}[a]`, "-map", "[v]", "-map", "[a]", ...to], 5);
      } else {
        const a = input(p.i - 1, frame(clips[p.i - 1].in) + lengthOf(clips[p.i - 1]) - p.seconds);
        const b = input(p.i, frame(clips[p.i].in));
        const second = a.count;
        await ffmpeg([...a.args, ...b.args, "-filter_complex", `[0:v:0]${picture(p.i - 1, p.seconds)}[v0];[${second}:v:0]${picture(p.i, p.seconds)}[v1];[v0][v1]blend=all_expr='A*(1-(N+1)/${Math.round(p.seconds * FPS) + 1})+B*((N+1)/${Math.round(p.seconds * FPS) + 1})',format=yuv420p[v];[${a.sound ? 0 : 1}:a:0]${voice(p.i - 1, p.seconds)},afade=t=out:d=${p.seconds}[a0];[${second + (b.sound ? 0 : 1)}:a:0]${voice(p.i, p.seconds)},afade=t=in:d=${p.seconds}[a1];[a0][a1]amix=inputs=2:normalize=0[a]`, "-map", "[v]", "-map", "[a]", ...to], 5);
      }
      await step((0.55 * (n + 1)) / list.length);
    }
    await fs.writeFile(at("list.txt"), list.map((_, n) => `file 'p${n}.mov'`).join("\n"));
    await ffmpeg(["-f", "concat", "-i", at("list.txt"), "-c", "copy", at("joined.mov")], 5);

    // 2. voices, music and effects together, then one loudness for the whole episode
    const sounds = cut.sounds.filter((s) => s.at < total && (s.to ?? total) - s.at > 0.1);
    const inputs: string[] = [];
    const graph: string[] = [];
    for (const [i, s] of sounds.entries()) {
      const file = at(`snd${i}${path.extname(s.fileKey)}`);
      await fs.writeFile(file, await load(s.fileKey));
      inputs.push(...(s.loop ? ["-stream_loop", "-1"] : []), "-i", file);
      const left = Math.min(total, s.to ?? total) - s.at;
      const plays = s.loop ? left : Math.min(left, s.length);
      const tail = Math.min(plays / 2, s.length > 20 && plays === left ? (s.to !== undefined && s.to < total - 0.1 ? 0.4 : 1.5) : 0.05); // music leaves gently when the episode ends first
      graph.push(`[${i + 1}:a:0]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,atrim=duration=${plays.toFixed(3)},${s.to === undefined ? "" : "afade=t=in:d=0.15,"}afade=t=out:st=${(plays - tail).toFixed(3)}:d=${tail.toFixed(3)},volume=${s.volume},adelay=${Math.round(s.at * 1000)}:all=1,apad,atrim=duration=${total.toFixed(4)}[s${i}]`);
    }
    const ducked = sounds.flatMap((s, i) => (s.duck ? [i] : []));
    // music dips when someone speaks and comes back in the pauses (values from wind-comic, see THIRD_PARTY.md)
    graph.push(`[0:a:0]aformat=sample_fmts=fltp:channel_layouts=stereo,asplit=${ducked.length + 1}[voice]${ducked.map((i) => `[k${i}]`).join("")}`);
    for (const i of ducked) graph.push(`[s${i}][k${i}]sidechaincompress=threshold=0.02:ratio=4:attack=20:release=350[d${i}]`);
    graph.push(`[voice]${sounds.map((s, i) => (s.duck ? `[d${i}]` : `[s${i}]`)).join("")}amix=inputs=${sounds.length + 1}:normalize=0:duration=first${cut.endFade ? `,afade=t=out:st=${Math.max(0, total - 0.6).toFixed(3)}:d=0.6` : ""}[mix]`);
    await ffmpeg(["-i", at("joined.mov"), ...inputs, "-filter_complex", graph.join(";"), "-map", "[mix]", "-c:a", "pcm_f32le", "-ar", "48000", at("mix.wav")], 10);
    const before = await loudness(at("mix.wav"));
    // the same gain everywhere keeps whispers quieter than shouts; only peaks are held back
    const gain = before === null ? 0 : Math.min(20, -14 - before);
    await step(0.65);

    // 3. subtitles, grain and the final file
    const overlays: string[] = [];
    const film = [cut.grain ? `noise=alls=${cut.grain}:allf=t+u` : "", cut.endFade ? `fade=t=out:st=${Math.max(0, total - 0.6).toFixed(3)}:d=0.6` : ""].filter(Boolean).join(",") || "null";
    const chain = [`[0:v:0]setpts=N/${FPS}/TB,${film}[f]`]; // even timing, whatever the joining left
    let last = "f";
    if (cut.subs !== "off")
      for (const [i, c] of cues(cut).entries()) {
        const s = await subtitle(c.text, cut.subs, W, H);
        await fs.writeFile(at(`sub${i}.png`), s.png);
        overlays.push("-i", at(`sub${i}.png`));
        // phones cover the lower part of a vertical video with buttons
        const bottom = Math.round(H * (H > W ? 0.24 : 0.09));
        chain.push(`[${last}][${i + 2}:v:0]overlay=x=${Math.round((W - s.width) / 2)}:y=${H - bottom - Math.round(s.height / 2)}:enable='gte(t,${c.from.toFixed(3)})*lt(t,${c.to.toFixed(3)})'[o${i}]`);
        last = `o${i}`;
      }
    const sound = `[1:a:0]volume=${gain.toFixed(2)}dB,aresample=192000,alimiter=limit=0.84:attack=1:release=80:level=false,aresample=48000[a]`;
    chain.push(`[${last}]format=yuv420p[v]`, sound);
    await ffmpeg(["-i", at("joined.mov"), "-i", at("mix.wav"), ...overlays, "-filter_complex", chain.join(";"), "-map", "[v]", "-map", "[a]", "-r", String(FPS), "-frames:v", String(Math.round(total * FPS)), "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-maxrate", "14M", "-bufsize", "28M", "-pix_fmt", "yuv420p", "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-c:a", "aac", "-b:a", "256k", "-movflags", "+faststart", at("episode.mp4")], 20);
    await step(0.85);

    // 4. the same episode for the site: no words in the picture, and small enough for its uploads
    const frames = Math.round(total * FPS);
    const small = Math.min(4000, Math.floor((46 * 8 * 1024) / Math.max(1, total)) - 200); // kilobits a second, under 50 MB
    if (small < 700) throw new Error("The episode is too long for the site");
    await ffmpeg(["-i", at("joined.mov"), "-i", at("mix.wav"), "-filter_complex", [`[0:v:0]setpts=N/${FPS}/TB,${film},format=yuv420p[v]`, sound].join(";"), "-map", "[v]", "-map", "[a]", "-r", String(FPS), "-frames:v", String(frames), "-c:v", "libx264", "-preset", "medium", "-crf", "21", "-maxrate", `${small}k`, "-bufsize", `${small * 2}k`, "-pix_fmt", "yuv420p", "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", at("web.mp4")], 20);
    await ffmpeg(["-ss", Math.min(1.2, total / 2).toFixed(2), "-i", at("web.mp4"), "-frames:v", "1", "-q:v", "3", at("poster.jpg")]);
    await step(0.95);

    const after = await loudness(at("episode.mp4"));
    return { file: await fs.readFile(at("episode.mp4")), web: await fs.readFile(at("web.mp4")), poster: await fs.readFile(at("poster.jpg")), seconds: total, loudness: after, findings: [...checkCut(cut), ...(await inspect(at("episode.mp4"), cut, after))] };
  });
}

async function loudness(file: string) {
  const { stderr } = await ffmpeg(["-i", file, "-map", "0:a:0", "-af", "loudnorm=print_format=json", "-f", "null", "-"], 5);
  const v = Number(stderr.match(/"input_i"\s*:\s*"([^"]+)"/)?.[1]);
  return Number.isFinite(v) && v > -65 ? v : null;
}

/** Watches the finished file for the faults a tired eye misses: black gaps, frozen pictures, silence. */
async function inspect(file: string, cut: Cut, level: number | null): Promise<Finding[]> {
  const { stderr } = await ffmpeg(["-i", file, "-filter_complex", "[0:v:0]scale=180:-2,blackdetect=d=0.6:pix_th=0.06,freezedetect=n=-60dB:d=2[v];[0:a:0]silencedetect=n=-50dB:d=3[a]", "-map", "[v]", "-map", "[a]", "-f", "null", "-"], 10);
  const { starts, total } = timeline(cut.clips);
  const finding = (at: number, text: string): Finding => ({ level: "look", at, clip: Math.max(0, starts.findLastIndex((s) => s <= at + 0.05)), text });
  const out: Finding[] = [];
  for (const m of stderr.matchAll(/black_start:([\d.]+) black_end:([\d.]+)/g)) if (Number(m[1]) < total - 1) out.push(finding(Number(m[1]), `The picture is black for ${(Number(m[2]) - Number(m[1])).toFixed(1)} s`));
  for (const m of stderr.matchAll(/freeze_start: ([\d.]+)/g)) out.push(finding(Number(m[1]), "The picture stands still for 2 s or more"));
  if (level === null) out.push({ level: "look", text: "The episode has no sound" });
  else {
    for (const m of stderr.matchAll(/silence_start: ([\d.]+)/g)) out.push(finding(Number(m[1]), "No sound at all for 3 s or more"));
    if (Math.abs(level + 14) > 1.5) out.push({ level: "look", text: `The episode is ${level < -14 ? "quieter" : "louder"} than other videos on a phone (${level.toFixed(1)} instead of -14 LUFS). Lower the loudest moments, then make it again.` });
  }
  return out;
}

/** Claims the work, so that pressing the button twice makes one file. */
export async function claim(episodeId: string) {
  const db = await getDb();
  const [row] = await db
    .update(schema.cut)
    .set({ state: "working", progress: 0, note: "", beatAt: new Date() })
    .where(and(eq(schema.cut.episodeId, episodeId), sql`(${schema.cut.state} <> 'working' or ${schema.cut.beatAt} < now() - interval '21 minutes')`))
    .returning();
  if (!row) throw new Error("The episode is already being made");
  if (!row.edit.clips.length) {
    await db.update(schema.cut).set({ state: "idle" }).where(eq(schema.cut.episodeId, episodeId));
    throw new Error("Add clips first");
  }
  return row;
}

export async function finish(row: Awaited<ReturnType<typeof claim>>) {
  const db = await getDb();
  const mine = eq(schema.cut.episodeId, row.episodeId);
  try {
    const edit = { ...EMPTY_CUT, ...row.edit };
    const takes = await db.select({ videoKey: schema.take.videoKey, sharpKey: schema.take.sharpKey }).from(schema.take).where(and(inArray(schema.take.id, edit.clips.map((c) => c.takeId)), isNotNull(schema.take.sharpKey)));
    const sharp = Object.fromEntries(takes.map((t) => [t.videoKey!, t.sharpKey!]));
    const made = await render(edit, async (done) => void (await db.update(schema.cut).set({ progress: Math.round(done * 100), beatAt: new Date() }).where(mine)), sharp);
    const name = newId("fin");
    const fileKey = await save(`episodes/${name}.mp4`, made.file);
    const webKey = await save(`episodes/${name}-web.mp4`, made.web);
    const posterKey = await save(`posters/${name}.jpg`, made.poster);
    await db.update(schema.cut).set({ state: "idle", progress: 100, finished: { fileKey, webKey, posterKey, at: new Date().toISOString(), seconds: made.seconds, loudness: made.loudness, findings: made.findings } }).where(mine);
    for (const old of [row.finished?.fileKey, row.finished?.webKey, row.finished?.posterKey]) if (old) await drop(old);
  } catch (e) {
    console.error("episode", row.episodeId, e);
    await db.update(schema.cut).set({ state: "failed", note: "The episode could not be made. Try again, and if it keeps failing, remove the clip you added last." }).where(mine);
  }
}
