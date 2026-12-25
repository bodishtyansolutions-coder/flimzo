import type { ScriptLine } from "./db/schema";

/**
 * Reads a script the way a short-drama editor would. The limits come from the vertical drama rules
 * published by Plot Party (screenplay-skills, MIT, see THIRD_PARTY.md).
 */
export type ScriptNote = { level: "fix" | "look"; scene?: number; text: string };
type Scene = { number: number; locationId: string | null; lines: ScriptLine[] };
const count = (s: string) => s.split(/\s+/).filter(Boolean).length;

export function checkScript(ep: { hook: string; cliffhanger: string }, scenes: Scene[], shots: { seconds: number }[][]): ScriptNote[] {
  const out: ScriptNote[] = [];
  const look = (text: string, scene?: number) => out.push({ level: "look", scene, text });
  const lines = scenes.flatMap((s) => s.lines.filter((l) => l.text.trim()).map((l) => ({ ...l, scene: s.number })));
  if (!lines.length) return out;

  for (const s of scenes) {
    const said = s.lines.filter((l) => l.kind === "dialogue" && l.text.trim());
    if (said.some((l) => !l.characterId)) out.push({ level: "fix", scene: s.number, text: "A spoken line has nobody assigned to it" });
    if (!s.lines.some((l) => l.text.trim())) out.push({ level: "fix", scene: s.number, text: "The scene is empty" });
    else if (!s.locationId) look("No location is chosen, so the place can change from shot to shot", s.number);
  }
  for (const l of lines) {
    if (l.kind !== "dialogue") continue;
    const sentences = l.text.split(/(?<=[.!?…])\s+/).filter(Boolean);
    const longest = Math.max(...sentences.map(count));
    if (longest > 14) look(`Long sentence (${longest} words): “${l.text.slice(0, 60)}${l.text.length > 60 ? "…" : ""}”. Under 12 words is easier to say and to read.`, l.scene);
    else if (sentences.length > 3) look(`“${l.text.slice(0, 60)}…” is ${sentences.length} sentences in one go. Let someone react in between.`, l.scene);
    if (/\bas you (already )?know\b|\blet me explain\b/i.test(l.text)) look(`“${l.text.slice(0, 60)}” explains to the viewer. Show it in a fight or an object instead.`, l.scene);
  }
  const open = lines.filter((l) => l.kind === "action" || l.kind === "dialogue")[0];
  if (open && /\b(establishing|wide view of|skyline|sunrise over|wakes up)\b/i.test(open.text)) look("The episode opens on scenery. Start with the conflict already moving.", open.scene);
  if (!ep.hook.trim()) look("No hook is written down. Decide what stops the thumb in the first 3 seconds.");
  if (!ep.cliffhanger.trim()) look("No cliffhanger is written down. The last seconds sell the next episode.");

  const all = shots.flat();
  const seconds = all.reduce((n, s) => n + s.seconds, 0);
  if (seconds > 180) look(`The script runs about ${seconds} s. Vertical episodes usually run 1 to 3 minutes.`);
  else if (seconds < 45) look(`The script runs only about ${seconds} s. Vertical episodes usually run 1 to 3 minutes.`);
  if (all.length > 2 && seconds / all.length > 10) look(`Shots average ${Math.round(seconds / all.length)} s. Add camera lines: 6 to 12 shots a minute keeps it moving.`);
  const places = new Set(scenes.map((s) => s.locationId).filter(Boolean)).size;
  if (places > 3) look(`${places} different places in one episode. Fewer places look more consistent and cost less.`);
  return out;
}
