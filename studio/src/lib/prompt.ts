import type { Earlier, ScriptLine, ShotPicture } from "./db/schema";
import { directionLines, FEELINGS, LEVELS, pick, type Direction } from "./direction";
import { clampSeconds, type VideoModel } from "./models";

/** What a shot needs to know about a locked person or place. */
export type Reference = { id: string; type: "character" | "location"; name: string; look: string; lighting: string; voice: string; voiceKey: string | null; images: { kind: string; fileKey: string }[] };

export const CHARACTER_VIEWS = ["Front", "Side", "Full body", "Expression", "Costume"] as const;
export const LOCATION_VIEWS = ["Wide", "Reverse", "Left", "Right", "Detail"] as const;
const ORDER: string[] = [...CHARACTER_VIEWS, ...LOCATION_VIEWS];

/** Shares the model's picture slots: everyone's best view first, then second views, and so on. */
export function choosePictures(refs: Reference[], max: number) {
  const queues = refs.map((r) => ({
    id: r.id,
    // people get more slots than places, because a face changing is what viewers notice
    left: [...r.images].sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind)).slice(0, r.type === "character" ? 5 : 2),
  }));
  const chosen: { refId: string; fileKey: string }[] = [];
  for (let round = 0; round < 5; round++)
    for (const q of queues) {
      const next = q.left[round];
      if (next && chosen.length < max) chosen.push({ refId: q.id, fileKey: next.fileKey });
    }
  return chosen;
}

/** How many reference pictures a shot will use, for its price. */
export const pictureCount = (looks: { id: string; type: "character" | "location"; kinds: string[] }[], max: number) =>
  choosePictures(looks.map((l) => ({ ...l, name: "", look: "", lighting: "", voice: "", voiceKey: null, images: l.kinds.map((kind) => ({ kind, fileKey: "" })) })), max).length;

/** How many earlier shots fit: the model's limit, after your own pictures and one picture of everybody. */
export const roomForEarlier = (max: number, added: number, refs: number) => Math.min(2, Math.max(0, max - added - refs));

type Before = { number: number; prompt: string; assetIds: string[] };
/**
 * Which earlier shots of a scene a new one should match: the latest from the same camera position, or else the latest
 * with the most of the same people; then the latest one showing somebody the first does not, or the shot right before.
 * The order of preference follows ViMax (MIT, see THIRD_PARTY.md).
 */
export function earlierShots(shots: Before[], now: Before): { shot: number; sameCamera: boolean }[] {
  const camera = (p: string) => p.match(/^Camera: (.+)$/m)?.[1].trim().toLowerCase() ?? "";
  const before = shots.filter((s) => s.number < now.number).sort((a, b) => b.number - a.number);
  if (!before.length) return [];
  const shared = (s: Before) => s.assetIds.filter((a) => now.assetIds.includes(a)).length;
  const same = (s: Before) => camera(now.prompt) !== "" && camera(s.prompt) === camera(now.prompt);
  const first = before.find((s) => same(s) && shared(s) >= Math.min(1, now.assetIds.length)) ?? before.reduce((best, s) => (shared(s) > shared(best) ? s : best));
  const missing = now.assetIds.filter((a) => !first.assetIds.includes(a));
  const second = before.find((s) => s !== first && s.assetIds.some((a) => missing.includes(a))) ?? (before[0] !== first ? before[0] : undefined);
  return [first, ...(second ? [second] : [])].map((s) => ({ shot: s.number, sameCamera: same(s) }));
}

const USES: Record<ShotPicture["use"], (tag: string, name: string) => string> = {
  start: (t) => `${t} is the exact first frame. Start from it and continue the movement naturally.`,
  look: (t) => `Take the light, colour and mood from ${t}, not its people or objects.`,
  object: (t, n) => `Show the object in ${t}${n ? ` (${n})` : ""} exactly as it is there: same shape, material and colour.`,
  place: (t) => `The place is the one in ${t}. Keep it the same.`,
  pose: (t) => `Take the pose and composition from ${t}, not the person.`,
};

/** The full text sent to the model: the shot, the director's choices, then who and where, tied to their pictures. */
export function writePrompt(text: string, style: string, refs: Reference[], m: VideoModel, more: { direction?: Direction; pictures?: ShotPicture[]; earlier?: Earlier[]; still?: boolean } = {}) {
  const d = more.direction ?? {};
  const shot = text.trim().replace(/@(?=\p{L})/gu, ""); // "@Vlad" is only how a name is typed
  // pictures added by hand always go in; characters and places share the rest
  const added = (more.pictures ?? []).slice(0, m.maxPictures);
  const earlier = (more.earlier ?? []).slice(0, roomForEarlier(m.maxPictures, added.length, refs.length));
  const pictures = [...added.map((p) => ({ refId: "", fileKey: p.fileKey })), ...choosePictures(refs, m.maxPictures - added.length - earlier.length)];
  const first = pictures.length + 1;
  pictures.push(...earlier.map((e) => ({ refId: "", fileKey: e.fileKey })));
  const voices: { refId: string; fileKey: string }[] = [];
  const tag = (kind: "Image" | "Audio", n: number) => (m.provider === "meta" ? `@${kind}${n}` : m.provider === "openrouter" ? `${kind} ${n}` : `reference ${kind.toLowerCase()} ${n}`);
  const lines = refs.map((r) => {
    const nums = pictures.flatMap((p, i) => (p.refId === r.id ? [tag("Image", i + 1)] : []));
    const shown = nums.length ? ` in ${nums.join(", ")}` : "";
    if (r.type === "location") return `Place: ${r.name}${shown}. ${r.look} Light: ${r.lighting || "as in the pictures"} Keep the room, furniture and windows exactly the same.`;
    let line = `${r.name} is the person${shown}. Keep exactly this face, hair, age and build. ${r.look}`;
    if (r.voiceKey && voices.length < m.maxVoices && shot.includes(`${r.name} says`)) {
      voices.push({ refId: r.id, fileKey: r.voiceKey });
      line += ` ${r.name} speaks with the voice in ${tag("Audio", voices.length)}.`;
    } else if (r.voice) line += ` Voice: ${r.voice}.`;
    const f = d.feelings?.[r.id];
    const feeling = FEELINGS.find((x) => x.id === f?.id);
    if (f && feeling) line += ` ${r.name} plays ${feeling.say} (${LEVELS[f.level]}).`;
    return line;
  });
  const chosen = directionLines(d, { camera: /^Camera: /m.test(shot), light: /^Light: /m.test(shot), still: more.still });
  const pace = more.still ? "" : pick("tempo", d.tempo)?.say;
  const look = style && `Style: ${style}${chosen.length ? " Where this differs from the choices above, follow the choices above." : ""}`;
  // faces always come from the locked pictures, so a small error can't grow from shot to shot
  const matched = earlier.map((e, i) => `${tag("Image", first + i)} is a moment from earlier in this scene${e.sameCamera ? ", from the same camera position" : ""}. Unless the script above changes them, keep the room, objects, clothes, hair, light and where people stand as they are there.${e.sameCamera ? " Keep the same view of the room." : " Use the new framing described above."}${refs.some((r) => r.type === "character") ? " Take faces only from the pictures of the people." : ""} Do not repeat its action.`);
  const prompt = [shot, ...chosen, pace, ...added.map((p, i) => USES[p.use](tag("Image", i + 1), p.name)), ...lines, ...matched, look, !more.still && pick("sound", d.sound)?.say, "No text, subtitles, logos or watermarks in the picture."].filter(Boolean).join("\n");
  return { prompt, pictures: pictures.map((p) => p.fileKey), voices: voices.map((v) => v.fileKey) };
}

export type PlannedShot = { prompt: string; seconds: number; characterIds: string[] };
const lineSeconds = (l: ScriptLine) => (l.kind === "dialogue" ? l.text.split(/\s+/).filter(Boolean).length / 2.4 + 0.6 : l.kind === "action" ? 2.5 : 0);

/** Finds people by full name, or by first name when nobody else has it ("Vlad" for "Vlad Dracula"). */
export function namedIn(text: string, people: { id: string; name: string }[]) {
  const words = new Set(text.match(/[\p{L}\p{N}'-]+/gu)?.map((w) => w.replace(/'s$/, "")));
  const first = (name: string) => name.split(/\s+/)[0];
  return people.filter((p) => text.includes(p.name) || (first(p.name).length > 2 && first(p.name) !== "The" && words.has(first(p.name)) && people.filter((o) => first(o.name) === first(p.name)).length === 1)).map((p) => p.id);
}

/**
 * Cuts a scene into shots. A camera line starts a new shot; a shot that would run too long is cut before the next line.
 * Lighting carries over until it changes. `cap` comes from the chosen tempo.
 */
export function cutScene(lines: ScriptLine[], people: { id: string; name: string }[], m: VideoModel, time: string, cap = Infinity): PlannedShot[] {
  const longest = Math.min(m.maxSeconds, Math.max(cap, m.minSeconds));
  const cut: { camera: string; light: string; lines: ScriptLine[]; seconds: number }[] = [];
  let light = "";
  let now: (typeof cut)[number] | undefined;
  const start = (camera: string) => cut.push((now = { camera, light, lines: [], seconds: 0 }));
  for (const l of lines.filter((x) => x.text.trim())) {
    if (l.kind === "camera") {
      if (now && !now.lines.length) now.camera = [now.camera, l.text].filter(Boolean).join(", ");
      else start(l.text);
      continue;
    }
    if (l.kind === "lighting") {
      light = l.text;
      if (now && !now.lines.length) now.light = light;
      continue;
    }
    const s = lineSeconds(l);
    if (!now) start("");
    else if (s && now.seconds && now.seconds + s > longest) start(now.camera);
    now!.lines.push(l);
    now!.seconds += s;
    now!.light ||= light;
  }
  return cut.filter((c) => c.lines.length).map((c) => {
    const text = c.lines.map((l) => {
      const who = people.find((p) => p.id === l.characterId)?.name;
      if (l.kind === "dialogue") return `${who ?? "A voice"} says: "${l.text.trim()}"`;
      if (l.kind === "performance") return `Acting: ${who ? `${who}, ` : ""}${l.text.trim()}`;
      return l.text.trim();
    });
    const named = namedIn([c.camera, ...text].join("\n"), people);
    return {
      prompt: [c.camera && `Camera: ${c.camera}`, `Time: ${time}`, c.light && `Light: ${c.light}`, ...text].filter(Boolean).join("\n"),
      seconds: clampSeconds(m, Math.ceil(c.seconds)),
      characterIds: people.filter((p) => c.lines.some((l) => l.characterId === p.id) || named.includes(p.id)).map((p) => p.id),
    };
  });
}
