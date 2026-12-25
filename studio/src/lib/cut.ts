/**
 * The edit of an episode: which part of which clip, in what order, with which words and sounds.
 * Everything here is plain arithmetic, shared by the editing room, the checks and the finished file.
 */
export const FPS = 24;
const BLACK = 0.25; // seconds each side of a cut through black

export type Join = "cut" | "fade" | "black";
export type Sub = { key: string; text: string; from: number; to: number }; // seconds inside the clip's file
export type CutClip = {
  key: string;
  takeId: string;
  name: string;
  scene: string | null; // clips of one scene are matched in colour
  videoKey: string;
  posterKey: string | null;
  length: number; // of the whole file
  in: number;
  out: number;
  join: Join; // how this clip begins
  volume: number;
  subs: Sub[];
  speech: [number, number][]; // where someone talks
  tint: [number, number, number]; // average colour
};
export type Sound = { key: string; name: string; fileKey: string; length: number; at: number; to?: number; volume: number; duck: boolean; loop: boolean; beats: number[] };
export type SubStyle = "clean" | "strong" | "boxed" | "off";
export type Cut = { clips: CutClip[]; sounds: Sound[]; subs: SubStyle; match: boolean; grain: number; endFade: boolean; ratio: "9:16" | "16:9" | "1:1" };
export const EMPTY_CUT: Cut = { clips: [], sounds: [], subs: "clean", match: true, grain: 0, endFade: true, ratio: "9:16" };

export const SIZE: Record<Cut["ratio"], [number, number]> = { "9:16": [1080, 1920], "16:9": [1920, 1080], "1:1": [1440, 1440] };
/** Every time lands on a whole frame, so picture and sound can never drift apart. */
export const frame = (t: number) => Math.round(t * FPS) / FPS;
export const lengthOf = (c: Pick<CutClip, "in" | "out">) => Math.max(1 / FPS, frame(c.out) - frame(c.in));

/** How long two clips overlap in a dissolve. Short clips get a shorter one. */
export function overlap(clips: CutClip[], i: number) {
  if (i < 1 || clips[i].join !== "fade") return 0;
  return frame(Math.min(0.5, lengthOf(clips[i - 1]) / 3, lengthOf(clips[i]) / 3));
}

/** Where every clip starts in the episode, and how long the episode is. */
export function timeline(clips: CutClip[]) {
  const starts: number[] = [];
  let end = 0;
  clips.forEach((c, i) => {
    starts.push(end - overlap(clips, i));
    end = starts[i] + lengthOf(c);
  });
  return { starts, total: end };
}

export type Piece = { kind: "clip"; i: number; from: number; to: number; fadeIn: number; fadeOut: number } | { kind: "mix"; i: number; seconds: number };
/** The episode as pieces that only need to be laid end to end. "mix" is the dissolve into clip i. */
export function pieces(clips: CutClip[]): Piece[] {
  return clips.flatMap((c, i) => {
    const before = overlap(clips, i);
    const after = i + 1 < clips.length ? overlap(clips, i + 1) : 0;
    const max = lengthOf(c) / 3;
    const body: Piece = { kind: "clip", i, from: frame(c.in) + before, to: frame(c.in) + lengthOf(c) - after, fadeIn: c.join === "black" && i > 0 ? Math.min(BLACK, max) : 0, fadeOut: clips[i + 1]?.join === "black" ? Math.min(BLACK, max) : 0 };
    return before ? [{ kind: "mix" as const, i, seconds: before }, body] : [body];
  });
}

export type Cue = { from: number; to: number; text: string; clip: number };
/** Subtitles in episode time. */
export function cues(cut: Pick<Cut, "clips">): Cue[] {
  const { starts } = timeline(cut.clips);
  return cut.clips
    .flatMap((c, i) => c.subs.map((s) => ({ clip: i, text: s.text.trim(), from: starts[i] + Math.max(s.from, c.in) - c.in, to: starts[i] + Math.min(s.to, c.out) - c.in })))
    .filter((s) => s.text && s.to - s.from > 0.05)
    .sort((a, b) => a.from - b.from);
}

// ── Subtitles ──────────────────────────────────────────────
/** What is spoken in a shot, from the text it was made with. */
export const spokenIn = (prompt: string) => [...prompt.matchAll(/^.* says: "(.+)"$/gm)].map((m) => m[1].trim());

/** Splits a line where a reader would breathe, into parts that fit on the screen. */
export function splitLine(text: string, max = 34): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const out: string[] = [];
  let now: string[] = [];
  for (const [i, w] of words.entries()) {
    now.push(w);
    const length = now.join(" ").length;
    const next = words[i + 1];
    if (!next) break;
    if (/[.!?…]["'”’]?$/.test(w) || length + next.length + 1 > max || (/[,;:–—]$/.test(w) && length > max * 0.5)) {
      out.push(now.join(" "));
      now = [];
    }
  }
  if (now.length) out.push(now.join(" "));
  // one short word alone reads badly
  if (out.length > 1 && !out.at(-1)!.includes(" ") && !/[.!?…]$/.test(out.at(-2)!)) {
    const last = out.pop()!;
    out[out.length - 1] += ` ${last}`;
  }
  return out;
}

/** Places the spoken lines over the parts of the clip where someone talks, each as long as its share of the words. */
export function autoSubs(lines: string[], speech: [number, number][], length: number, key: (i: number) => string): Sub[] {
  const parts = lines.flatMap((l) => splitLine(l));
  if (!parts.length) return [];
  const weight = parts.map((p) => p.replace(/\s/g, "").length + 2);
  const all = weight.reduce((a, b) => a + b, 0);
  const guess = Math.min(length - 0.2, lines.join(" ").split(/\s+/).length / 2.4 + 0.5);
  const talk = speech.length ? speech : ([[0.2, Math.max(0.7, guess)]] as [number, number][]);
  const talking = talk.reduce((n, [a, b]) => n + b - a, 0);
  // a moment of talking time → the moment in the clip
  const at = (t: number, end: boolean) => {
    for (const [a, b] of talk) {
      if (end ? t <= b - a + 1e-6 : t < b - a - 1e-6) return a + t;
      t -= b - a;
    }
    return talk.at(-1)![1];
  };
  let sum = 0;
  const subs = parts.map((text, i) => {
    const from = at((sum / all) * talking, false);
    sum += weight[i];
    return { key: key(i), text, from, to: at((sum / all) * talking, true) };
  });
  // stay long enough to be read, without running into the next one
  return subs.map((s, i) => ({ ...s, from: round(s.from), to: round(Math.min(Math.max(s.to + 0.15, s.from + 0.7), subs[i + 1]?.from ?? length, length)) }));
}
export const round = (t: number) => Math.round(t * 100) / 100;

const stamp = (t: number) => {
  const ms = Math.max(0, Math.round(t * 1000));
  const p = (n: number, w = 2) => String(n).padStart(w, "0");
  return `${p(Math.floor(ms / 3600e3))}:${p(Math.floor(ms / 60e3) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`;
};
export const toSrt = (cut: Cut) => cues(cut).map((c, i) => `${i + 1}\n${stamp(c.from)} --> ${stamp(c.to)}\n${c.text}\n`).join("\n");

// ── Help with cutting ──────────────────────────────────────
/** Takes the dead time off both ends of clips with speech. Silence in the middle stays: a pause is acting. */
export function tighten(clips: CutClip[]): CutClip[] {
  return clips.map((c) => {
    if (!c.speech.length) return c;
    const first = c.speech[0][0] - 0.25;
    const last = c.speech.at(-1)![1] + 0.4;
    const from = Math.max(c.in, first);
    const to = Math.min(c.out, last);
    return to - from < 1.2 ? c : { ...c, in: frame(from), out: frame(to) };
  });
}

const inSpeech = (c: CutClip, t: number) => c.speech.some(([a, b]) => t > a + 0.05 && t < b - 0.05);

/** Moves each cut to the nearest beat of the music, when that needs less than a third of a second and cuts no word. */
export function onBeat(clips: CutClip[], sound: Sound): { clips: CutClip[]; moved: number } {
  const beats = sound.beats.map((b) => b + sound.at);
  const out = clips.map((c) => ({ ...c }));
  let moved = 0;
  for (let i = 0; i < out.length - 1; i++) {
    const cutAt = timeline(out).starts[i + 1];
    const beat = beats.reduce<number | null>((best, b) => (best === null || Math.abs(b - cutAt) < Math.abs(best - cutAt) ? b : best), null);
    if (beat === null || Math.abs(beat - cutAt) > 0.33) continue;
    const to = frame(out[i].out + beat - cutAt);
    if (to === frame(out[i].out) || to > out[i].length || to - out[i].in < 0.5 || inSpeech(out[i], to)) continue;
    out[i].out = to;
    moved++;
  }
  return { clips: out, moved };
}

/** Gentle colour correction toward the middle of the scene. Colour casts are pulled in more than brightness, because close-ups and wide shots differ in brightness by nature. */
export function matchColour(clips: CutClip[]): [number, number, number][] {
  const median = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)];
  const light = (c: number[]) => Math.max(1, c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722);
  return clips.map((c) => {
    const group = c.scene ? clips.filter((x) => x.scene === c.scene) : [];
    if (new Set(group.map((x) => x.takeId)).size < 2) return [1, 1, 1];
    const goal = median(group.map((x) => light(x.tint)));
    const bright = 1 + 0.35 * (goal / light(c.tint) - 1);
    return [0, 1, 2].map((k) => {
      const share = median(group.map((x) => (x.tint[k] + 4) / (light(x.tint) + 4)));
      const cast = 1 + 0.7 * (share / ((c.tint[k] + 4) / (light(c.tint) + 4)) - 1);
      return Math.round(Math.min(1.18, Math.max(0.85, bright * cast)) * 1000) / 1000;
    }) as [number, number, number];
  });
}

// ── Checks ─────────────────────────────────────────────────
export type Finding = { level: "fix" | "look"; text: string; at?: number; clip?: number };
export function checkCut(cut: Cut): Finding[] {
  const out: Finding[] = [];
  const { starts, total } = timeline(cut.clips);
  if (!cut.clips.length) return out;
  const first = lengthOf(cut.clips[0]);
  if (first > 5 && cut.clips.length > 1) out.push({ level: "look", clip: 0, at: 0, text: `The first shot runs ${first.toFixed(1)} s. Viewers decide in about 3 seconds, so start later in it or cut sooner.` });
  if (total > 180) out.push({ level: "look", text: `The episode is ${Math.round(total)} s long. Vertical episodes usually run 1 to 3 minutes.` });
  cut.clips.forEach((c, i) => {
    if (inSpeech(c, c.in)) out.push({ level: "fix", clip: i, at: starts[i], text: `${c.name} begins in the middle of a word` });
    if (inSpeech(c, c.out)) out.push({ level: "fix", clip: i, at: starts[i], text: `${c.name} ends in the middle of a word` });
    if (i && lengthOf(c) > 12) out.push({ level: "look", clip: i, at: starts[i], text: `${c.name} runs ${lengthOf(c).toFixed(0)} s without a cut` });
    if (i && lengthOf(c) < 0.5) out.push({ level: "look", clip: i, at: starts[i], text: `${c.name} is on screen for only ${lengthOf(c).toFixed(1)} s` });
  });
  const fast = cut.subs === "off" ? [] : cues(cut).filter((q) => q.text.length / (q.to - q.from) > 22);
  for (const clip of new Set(fast.map((q) => q.clip))) {
    const here = fast.filter((q) => q.clip === clip);
    out.push({ level: "look", clip, at: here[0].from, text: here.length === 1 ? `“${here[0].text}” is too fast to read` : `${here.length} subtitles in ${cut.clips[clip].name} are too fast to read. The line is long for this clip.` });
  }
  return out;
}

// ── Timeline for an editing program ────────────────────────
const esc = (s: string) => s.replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[c]!);
/** Final Cut Pro 7 XML, which DaVinci Resolve and Premiere Pro open. `url` turns a file key into a file address. */
export function toXml(cut: Cut, title: string, url: (key: string) => string) {
  const { starts, total } = timeline(cut.clips);
  const [w, h] = SIZE[cut.ratio];
  const n = (t: number) => Math.round(t * FPS);
  const rate = `<rate><timebase>${FPS}</timebase><ntsc>FALSE</ntsc></rate>`;
  const seen = new Set<string>();
  const file = (key: string, name: string, length: number, video: boolean) => {
    const id = esc(key.replace(/\W/g, "-"));
    if (seen.has(id)) return `<file id="${id}"/>`;
    seen.add(id);
    return `<file id="${id}"><name>${esc(name)}</name><pathurl>${esc(url(key))}</pathurl>${rate}<duration>${n(length)}</duration><media>${video ? "<video/>" : ""}<audio><channelcount>2</channelcount></audio></media></file>`;
  };
  const item = (kind: string, i: number, name: string, start: number, end: number, from: number, to: number, f: string) =>
    `<clipitem id="${kind}-${i + 1}"><name>${esc(name)}</name><duration>${to - from}</duration>${rate}<start>${start}</start><end>${end}</end><in>${from}</in><out>${to}</out>${f}${kind === "v" ? "" : "<sourcetrack><mediatype>audio</mediatype><trackindex>1</trackindex></sourcetrack>"}</clipitem>`;
  // dissolves overlap two clips, so clips alternate between two tracks
  const tracks = [0, 1].map((t) => cut.clips.map((c, i) => ({ c, i })).filter(({ i }) => i % 2 === t));
  const place = (kind: string) => tracks.map((list) => `<track>${list.map(({ c, i }) => item(kind, i, c.name, n(starts[i]), n(starts[i] + lengthOf(c)), n(c.in), n(c.in) + n(lengthOf(c)), file(c.videoKey, c.name, c.length, true))).join("")}</track>`).join("");
  const sounds = cut.sounds.map((s, i) => `<track>${item("s", i, s.name, n(s.at), Math.min(n(s.to ?? total), n(s.at + s.length)), 0, Math.min(n(s.to ?? total) - n(s.at), n(s.length)), file(s.fileKey, s.name, s.length, false))}</track>`).join("");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE xmeml>\n<xmeml version="5"><sequence id="episode"><name>${esc(title)}</name><duration>${n(total)}</duration>${rate}<media><video><format><samplecharacteristics><width>${w}</width><height>${h}</height>${rate}</samplecharacteristics></format>${place("v")}</video><audio>${place("a")}${sounds}</audio></media></sequence></xmeml>\n`;
}
