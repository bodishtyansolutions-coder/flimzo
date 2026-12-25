import type { Direction } from "./direction";

/** What Blender builds and films. The scene itself is made by blender/studio.py. */
export const SETS = [
  { id: "castle", name: "Castle on a cliff", words: /castle|poenari|fortress|battlement|citadel/i },
  { id: "city", name: "City with the black tower", words: /\bcity\b|skyline|bucharest|street|tower|skyscraper|rooftop|traffic/i },
  { id: "forest", name: "Forest path", words: /forest|woods|\btrees\b|clearing/i },
  { id: "mountains", name: "Mountains", words: /mountain|carpathian|valley|ridge|gorge|argeș|arges/i },
  { id: "sea", name: "Ship at sea", words: /\bsea\b|ocean|\bship\b|harbour|waves|shore/i },
  { id: "hall", name: "Gothic hall", words: /\bhall\b|throne|crypt|chapel|church|cathedral|vault|monastery/i },
  { id: "office", name: "Office above the city", words: /office|penthouse|boardroom|\bdesk\b/i },
  { id: "club", name: "Night club", words: /\bclub\b|nightclub|dance ?floor|velvet|\bbar\b/i },
] as const;
export const TIMES = ["night", "dusk", "dawn", "day"] as const;
export const WEATHERS = [
  { id: "clear", name: "Clear", words: /$^/ },
  { id: "fog", name: "Fog", words: /\bfog|\bmist|haze/i },
  { id: "rain", name: "Rain", words: /\brain/i },
  { id: "snow", name: "Snow", words: /\bsnow|blizzard/i },
  { id: "storm", name: "Storm", words: /storm|lightning|thunder/i },
] as const;
export const EFFECTS = [
  { id: "bats", name: "Bats", words: /\bbats?\b/i, outside: true },
  { id: "fire", name: "Fire", words: /\bfire\b|flames?\b|burning|burns\b|\bpyre\b/i, outside: false },
  { id: "smoke", name: "Smoke", words: /\bsmoke\b/i, outside: false },
  { id: "embers", name: "Embers", words: /ember|sparks|\bash(es)?\b/i, outside: false },
  { id: "curtains", name: "Moving curtains", words: /curtain|drapes|banner|\bflag\b/i, outside: false },
  { id: "shatter", name: "Breaking glass", words: /shatter|breaks? apart|smash|explod|crumbl/i, outside: false },
] as const;

export type SetId = (typeof SETS)[number]["id"];
export type EffectId = (typeof EFFECTS)[number]["id"];
export type View = { move: string; size: "wide" | "medium" | "detail"; angle: "front" | "left" | "right" | "reverse"; lens: "wide" | "normal" | "long" };
export type Recipe = { set: SetId; time: (typeof TIMES)[number]; weather: (typeof WEATHERS)[number]["id"]; effects: EffectId[]; seed: number; view: View };

export const VIEWS = { Wide: { angle: "front", size: "wide" }, Reverse: { angle: "reverse", size: "wide" }, Left: { angle: "left", size: "medium" }, Right: { angle: "right", size: "medium" }, Detail: { angle: "front", size: "detail" } } as const;

/** The place a text is about, or null when nothing here fits. */
export const setIn = (text: string): SetId | null => SETS.find((s) => s.words.test(text))?.id ?? null;

/** The director's own camera choices, in the moves Blender knows. */
const MOVES: Record<string, string> = {
  locked: "static", breathing: "static", "push-in": "push-in", "rush-in": "push-in", "zoom-in": "push-in", "pull-back": "pull-back", "zoom-out": "pull-back", vertigo: "push-in",
  "pan-left": "truck-left", "slide-left": "truck-left", "pan-right": "truck-right", "slide-right": "truck-right", whip: "truck-right", "tilt-up": "rise", rise: "rise", "crane-up": "rise",
  "tilt-down": "descend", sink: "descend", "crane-in": "descend", "orbit-left": "orbit", "orbit-right": "orbit", "fast-orbit": "orbit", "frozen-orbit": "orbit",
};
/** A camera line in the script wins over the director's choice. */
const moveOf = (line: string, d: Direction): string => {
  if (/\borbit|circl|around it/i.test(line)) return "orbit";
  if (/\bfly|\bflies|drone|aerial/i.test(line)) return "fly-over";
  if (/pull(s|ing)? (back|out)|dolly out/i.test(line)) return "pull-back";
  if (/push|dolly in|moves? in\b/i.test(line)) return "push-in";
  if (/crane up|\bris(e|es|ing)\b|tilt(s|ing)? up/i.test(line)) return "rise";
  if (/crane down|descend|\bsink|tilt(s|ing)? down/i.test(line)) return "descend";
  if (/(truck|track|slid|pan)\w* (to the )?left/i.test(line)) return "truck-left";
  if (/truck|track|slid(e|es|ing)|\bpan(s|ning)?\b/i.test(line)) return "truck-right";
  if (/static|locked/i.test(line)) return "static";
  return MOVES[d.move ?? ""] ?? "push-in";
};

/** Reads a shot and decides what to build. A place's own set wins over what the text mentions. */
export function recipeFor(prompt: string, base: Partial<Recipe> | null, direction: Direction = {}): Recipe | null {
  const set = base?.set ?? setIn(prompt);
  if (!set) return null;
  const camera = prompt.match(/^Camera: (.+)$/m)?.[1] ?? "";
  const when = (prompt.match(/^Time: (.+)$/m)?.[1] ?? prompt).toLowerCase();
  const time = /dawn|morning|sunrise/.test(when) ? "dawn" : /dusk|evening|sunset/.test(when) ? "dusk" : /\bday\b|noon|afternoon/.test(when) ? "day" : (/night/.test(when) ? "night" : (base?.time ?? "night"));
  const inside = ["hall", "office", "club"].includes(set);
  return {
    set,
    time,
    weather: WEATHERS.find((w) => w.words.test(prompt))?.id ?? base?.weather ?? (inside ? "clear" : "fog"),
    effects: [...new Set([...(base?.effects ?? []), ...EFFECTS.filter((e) => e.words.test(prompt) && !(e.outside && inside)).map((e) => e.id)])],
    seed: base?.seed ?? 1,
    view: {
      move: moveOf(camera, direction),
      size: /extreme close|close-?up|detail|insert|macro/i.test(camera) ? "detail" : /medium/i.test(camera) ? "medium" : /wide/i.test(camera) ? "wide" : direction.frame === "detail" || direction.frame === "close" ? "detail" : direction.frame === "medium" ? "medium" : "wide",
      angle: /reverse|from behind/i.test(camera) ? "reverse" : /from the left/i.test(camera) ? "left" : /from the right/i.test(camera) ? "right" : "front",
      lens: /telephoto|long lens/i.test(camera) || Number(direction.focal) >= 85 ? "long" : /normal lens|50 ?mm/i.test(camera) || direction.focal === "50" ? "normal" : "wide",
    },
  };
}

const PEOPLE = /\b(man|men|woman|women|people|crowds?|guards?|girls?|boys?|soldiers?|riders?|dancers?|children|child|bod(y|ies)|corpse|faces?|hands?|fingers?|eyes|lips|wrist|he|she|they|him|her|his|their|them)\b/i;
/** A picture of one thing or through somebody's eyes. Blender only knows whole places. */
const CLOSE = /close-?up|insert|tight|point of view|\bpov\b|over the shoulder|over \w+'s|from behind|handheld|hold on/i;

/**
 * Whether a shot belongs in Blender: a wide look at a place, the weather or an effect, and nobody in it. A location
 * whose pictures did not come from Blender stays with the video models, or the same room would suddenly look different.
 */
export function suitsBlender(shot: { prompt: string; characterIds: string[] }, place: { recipe: Partial<Recipe> | null } | null, direction: Direction = {}): Recipe | null {
  if (shot.characterIds.length || (place && !place.recipe)) return null;
  const camera = shot.prompt.match(/^Camera: (.+)$/m)?.[1] ?? "";
  const seen = shot.prompt.replace(/^(Camera|Time|Light|Sound): .*$/gm, "").trim();
  if (/\bsays: "|^Acting:/m.test(shot.prompt) || CLOSE.test(camera) || PEOPLE.test(`${camera} ${seen}`) || /\b\p{Lu}{4,}\b/u.test(seen)) return null;
  // what happens must be something these sets can show, not a key turning or a message arriving
  if (!seen || !(setIn(seen) || WEATHERS.some((w) => w.words.test(seen)) || EFFECTS.some((e) => e.words.test(seen)))) return null;
  return recipeFor(shot.prompt, place?.recipe ?? null, direction);
}

/** Two seconds of the place before a scene starts. */
export const OPENING_SECONDS = 2;
export const openingOf = (base: Partial<Recipe>, time: string, direction: Direction = {}): Recipe => recipeFor(`Time: ${time}`, base, direction)!;
