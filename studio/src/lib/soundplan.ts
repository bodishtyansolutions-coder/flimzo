import { timeline, type Cut, type Sound } from "./cut";
import type { SoundUse } from "./db/schema";

type Place = { id: string; type: string; name: string; role: string; look: string };
export type Known = { id: string; use: SoundUse; assetId: string | null; name: string; prompt: string; fileKey: string; length: number; beats: number[] };
export type Need = { use: SoundUse; assetId: string | null; name: string; prompt: string; seconds: number; at: number; to: number; volume: number; loop: boolean };

const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, "").replace(/\s+/g, " ").trim();

/** What a place sounds like when nobody speaks. */
export const placePrompt = (a: Place) => `Steady background sound of this place, recorded on location: ${a.name}. ${a.look} Continuous quiet room tone with a few distant details that fit the place. No music, no voices, no sudden loud sounds.`;
/** One piece of music that returns whenever the character or place matters. */
export const themePrompt = (a: Place) => `A 60-second instrumental film theme for ${a.type === "character" ? "a character" : "a place"} in a dark modern drama series. ${a.name}: ${[a.role, a.look].filter(Boolean).map((x) => x.replace(/\.?$/, ".")).join(" ")} One short melody that is easy to recognise, slow build, calm enough to play under dialogue, ends as it began so it can repeat. Instrumental only, no vocals.`.replace(/\s+/g, " ");
export const effectPrompt = (what: string) => `${what.trim().replace(/^./, (c) => c.toUpperCase()).replace(/\.?$/, ".")} Clear close recording of only this sound, no music, no voices.`;

/** The sounds a script names for a shot. */
export const soundsIn = (prompt: string) => [...prompt.matchAll(/^Sound: (.+)$/gim)].map((m) => m[1].trim()).filter((s) => !/^(silence|nothing|no sound)/i.test(s));

/**
 * Everything an episode should be heard with: a steady sound under each scene, the effects its script names, and the
 * theme of the person seen most.
 */
export function planSound(cut: Pick<Cut, "clips">, scenes: { id: string; locationId: string | null }[], assets: Place[], shots: Record<string, { prompt: string; assetIds: string[] }>): Need[] {
  const { starts, total } = timeline(cut.clips);
  if (!cut.clips.length) return [];
  const needs: Need[] = [];
  cut.clips.forEach((c, i) => {
    if (i && cut.clips[i - 1].scene === c.scene) return;
    const place = assets.find((a) => a.id === scenes.find((s) => s.id === c.scene)?.locationId);
    if (!place) return;
    let end = i;
    while (end + 1 < cut.clips.length && cut.clips[end + 1].scene === c.scene) end++;
    needs.push({ use: "place", assetId: place.id, name: place.name, prompt: placePrompt(place), seconds: 45, at: starts[i], to: starts[end + 1] ?? total, volume: 0.35, loop: true });
  });
  cut.clips.forEach((c, i) => {
    if (c.in > 0.5) return; // the second half of a split clip
    for (const what of soundsIn(shots[c.takeId]?.prompt ?? "")) needs.push({ use: "effect", assetId: null, name: what.slice(0, 80), prompt: effectPrompt(what), seconds: 6, at: starts[i] + 0.2, to: total, volume: 0.8, loop: false });
  });
  const seen = new Map<string, number>();
  for (const c of cut.clips) for (const id of shots[c.takeId]?.assetIds ?? []) if (assets.find((a) => a.id === id)?.type === "character") seen.set(id, (seen.get(id) ?? 0) + 1);
  const lead = assets.find((a) => a.id === [...seen].sort((a, b) => b[1] - a[1])[0]?.[0]);
  if (lead) needs.push({ use: "theme", assetId: lead.id, name: `${lead.name}, theme`, prompt: themePrompt(lead), seconds: 60, at: 0, to: total, volume: 0.3, loop: true });
  return needs;
}

/** A sound from the library that fits, the newest first. */
export const matching = (n: Pick<Need, "use" | "assetId" | "prompt">, known: Known[]) =>
  known.find((k) => k.use === n.use && (n.use === "effect" ? plain(k.prompt) === plain(n.prompt) : k.assetId === n.assetId));

/** Puts the sounds that exist on the timeline. `auto-` keys mark them, so planning again replaces only these. */
export function placeSounds(needs: Need[], known: Known[]): Sound[] {
  return needs.flatMap((n, i) => {
    const k = matching(n, known);
    if (!k) return [];
    const r = (t: number) => Math.round(t * 1000) / 1000;
    return [{ key: `auto-${i}-${k.id}`, name: k.name.slice(0, 120), fileKey: k.fileKey, length: k.length, at: r(n.at), ...(n.loop ? { to: r(n.to) } : {}), volume: n.volume, duck: n.use !== "effect", loop: n.loop, beats: n.use === "theme" ? k.beats : [] }];
  });
}
