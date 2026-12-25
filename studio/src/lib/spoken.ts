/** Who says what in a shot, and how, from the text it was made with. */
export type Spoken = { who: string; how: string; text: string };
export function spokenBy(prompt: string): Spoken[] {
  const how = new Map<string, string>();
  const out: Spoken[] = [];
  for (const line of prompt.split("\n")) {
    const said = line.match(/^(.+?) says: "(.+)"$/);
    if (said) {
      out.push({ who: said[1].trim(), how: how.get(said[1].trim()) ?? "", text: said[2].trim() });
      continue;
    }
    const acting = line.match(/^Acting: ([^,]+), (.+)$/);
    if (acting) how.set(acting[1].trim(), acting[2].trim().slice(0, 120));
  }
  return out;
}

/** The text for the voice service: how it is said goes in brackets before the words. */
export const directed = (s: Spoken) => `${s.how ? `[${s.how.replace(/[[\]]/g, "")}] ` : ""}${s.text}`;

/**
 * Where each new line goes in the clip: where the old one began when that is free, never over the line before.
 * `speed` above 1 means everything must be spoken faster to fit.
 */
export function placeLines(wanted: number[], lengths: number[], clip: number): { at: number[]; speed: number } | null {
  const GAP = 0.12;
  const need = lengths.reduce((a, b) => a + b, 0);
  const speed = Math.max(1, need / Math.max(0.1, clip - 0.1 - GAP * (lengths.length - 1)));
  if (speed > 1.25) return null;
  const long = lengths.map((l) => l / speed);
  const at: number[] = [];
  long.forEach((l, i) => at.push(Math.max(wanted[i] ?? 0, i ? at[i - 1] + long[i - 1] + GAP : 0)));
  // too late to finish: move the last lines forward, one after another
  let end = clip - 0.05;
  for (let i = long.length - 1; i >= 0; i--) {
    at[i] = Math.max(0, Math.min(at[i], end - long[i]));
    end = at[i] - GAP;
  }
  return { at: at.map((t) => Math.round(t * 1000) / 1000), speed: Math.round(speed * 1000) / 1000 };
}
