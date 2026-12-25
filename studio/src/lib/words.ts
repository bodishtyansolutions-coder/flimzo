import { round, splitLine, type Sub } from "./cut";

export type Heard = { text: string; from: number; to: number };
const plain = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]/gu, "");
const near = (a: string, b: string) => a === b || (a.length > 3 && b.length > 3 && (a.startsWith(b.slice(0, 4)) || b.startsWith(a.slice(0, 4))));

/**
 * Gives every word of the script the moment it was heard. The words come from the script, only the times from the
 * listening, so a misheard name can never reach the screen. Null when too little of it matches to be trusted.
 */
export function exactSubs(lines: string[], heard: Heard[], length: number, key: (i: number) => string): Sub[] | null {
  const parts = lines.flatMap((l) => splitLine(l));
  const words = parts.flatMap((p, part) => p.split(/\s+/).filter((w) => plain(w)).map((w) => ({ part, w: plain(w) })));
  const ears = heard.map((h) => ({ ...h, w: plain(h.text) })).filter((h) => h.w && h.to >= h.from);
  if (!words.length || !ears.length) return null;
  // the longest run of matching words in the same order
  const best = Array.from({ length: words.length + 1 }, () => new Uint16Array(ears.length + 1));
  for (let i = words.length - 1; i >= 0; i--) for (let j = ears.length - 1; j >= 0; j--) best[i][j] = near(words[i].w, ears[j].w) ? best[i + 1][j + 1] + 1 : Math.max(best[i + 1][j], best[i][j + 1]);
  if (best[0][0] < words.length * 0.5) return null;
  const from: (number | undefined)[] = Array(words.length);
  const to: (number | undefined)[] = Array(words.length);
  for (let i = 0, j = 0; i < words.length && j < ears.length; ) {
    if (near(words[i].w, ears[j].w) && best[i][j] === best[i + 1][j + 1] + 1) {
      from[i] = ears[j].from;
      to[i++] = ears[j++].to;
    } else if (best[i + 1][j] >= best[i][j + 1]) i++;
    else j++;
  }
  // words nobody recognised share the time between their neighbours
  for (let i = 0; i < words.length; i++) {
    if (from[i] !== undefined) continue;
    let end = i;
    while (end < words.length && from[end] === undefined) end++;
    const a = i ? to[i - 1]! : Math.max(0, (from[end] ?? 0.3) - 0.3 * (end - i));
    const b = from[end] ?? Math.min(length, a + 0.35 * (end - i));
    for (let k = i; k < end; k++) {
      from[k] = a + ((b - a) * (k - i)) / (end - i);
      to[k] = a + ((b - a) * (k - i + 1)) / (end - i);
    }
    i = end - 1;
  }
  const subs = parts.map((text, part) => {
    const mine = words.flatMap((w, i) => (w.part === part ? [i] : []));
    return mine.length ? { key: key(part), text, from: Math.max(0, from[mine[0]]! - 0.05), to: to[mine.at(-1)!]! + 0.2 } : null;
  }).filter((s) => s !== null);
  return subs.map((s, i) => ({ ...s, from: round(s.from), to: round(Math.min(Math.max(s.to, s.from + 0.7), subs[i + 1]?.from ?? length, length)) }));
}
