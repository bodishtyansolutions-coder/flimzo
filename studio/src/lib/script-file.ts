import { z } from "zod";

/** The file finished scripts arrive in. The format is described in the README. */
const text = (max: number) => z.string().trim().max(max, `is longer than ${max} characters`);
const person = z.object({ name: text(120).min(1), was: text(120).optional(), role: text(300).default(""), look: text(2000).default(""), voice: text(600).default("") });
const place = z.object({ name: text(120).min(1), was: text(120).optional(), look: text(2000).default(""), lighting: text(600).default("") });
const line = z.object({ kind: z.enum(["action", "dialogue", "performance", "lighting", "camera"], "is not a known kind of line"), text: text(1000).min(1, "is empty"), character: z.string().nullish() });
const FILE = z.object({
  season: z.number().int().min(1).default(1),
  characters: z.array(person).default([]),
  locations: z.array(place).default([]),
  episodes: z.array(z.object({
    number: z.number().int().min(1).max(200), title: text(120).min(1), hook: text(600).default(""), outline: text(4000).default(""), cliffhanger: text(600).default(""),
    cast: z.array(z.string()).max(60).default([]),
    scenes: z.array(z.object({ title: text(120).default(""), location: z.string().nullish(), time: text(40).default("Night"), lines: z.array(line).max(120, "has more than 120 lines") })).max(20).default([]),
  })).min(1, "are missing"),
});
export type ScriptFile = z.infer<typeof FILE>;
export type Have = { people: { name: string }[]; places: { name: string }[]; episodes: { season: number; number: number; scenes: number }[]; seasons: number[] };
export type Plan = {
  file: ScriptFile;
  addPeople: ScriptFile["characters"];
  addPlaces: ScriptFile["locations"];
  renames: { from: string; to: string }[];
  fresh: number[]; // episodes the season does not have, or has without a script
  taken: number[]; // episodes that already have a script
};

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Reads one or more files and says exactly what loading them would do. Throws a sentence when something is wrong. */
export function planImport(files: string[], have: Have): Plan {
  const parts = files.map((f, i) => {
    let data: unknown;
    try {
      data = JSON.parse(f);
    } catch {
      throw new Error(`${files.length > 1 ? `File ${i + 1}` : "This file"} is not a script file. It has to be JSON.`);
    }
    const r = FILE.safeParse(data);
    if (r.success) return r.data;
    const { path, message } = r.error.issues[0];
    const at = path.map((p, j) => (typeof p === "number" ? ` ${p + 1}` : j ? `, ${p === "lines" ? "line" : p === "scenes" ? "scene" : String(p)}` : p === "episodes" ? "episode" : String(p))).join("");
    throw new Error(`Problem in ${String(at) || "the file"}: ${message.replace(/^Invalid input: /, "")}`);
  });
  if (new Set(parts.map((p) => p.season)).size > 1) throw new Error("These files are for different seasons. Load one season at a time.");
  const once = <T extends { name: string }>(list: T[]) => list.filter((x, i) => list.findIndex((y) => same(x.name, y.name)) === i);
  const file: ScriptFile = {
    season: parts[0]?.season ?? 1,
    characters: once(parts.flatMap((p) => p.characters)),
    locations: once(parts.flatMap((p) => p.locations)),
    episodes: parts.flatMap((p) => p.episodes).sort((a, b) => a.number - b.number),
  };
  const twice = file.episodes.find((e, i) => file.episodes[i + 1]?.number === e.number);
  if (twice) throw new Error(`Episode ${twice.number} is in there twice`);
  if (!have.seasons.includes(file.season)) throw new Error(`Season ${file.season} does not exist yet. Add it first.`);

  const renames: Plan["renames"] = [];
  const missing = <T extends { name: string; was?: string }>(listed: T[], known: { name: string }[], used: string[], blank: (name: string) => T) => {
    const named = [...listed];
    for (const u of used) if (u.trim() && !named.some((x) => same(x.name, u))) named.push(blank(u.trim()));
    return named.filter((x) => {
      if (known.some((k) => same(k.name, x.name))) return false;
      const old = x.was && known.find((k) => same(k.name, x.was!));
      if (old) renames.push({ from: old.name, to: x.name });
      return !old;
    });
  };
  const said = file.episodes.flatMap((e) => [...e.cast, ...e.scenes.flatMap((s) => s.lines.flatMap((l) => l.character ?? []))]);
  const addPeople = missing(file.characters, have.people, said, (name) => ({ name, role: "", look: "", voice: "" }));
  const addPlaces = missing(file.locations, have.places, file.episodes.flatMap((e) => e.scenes.flatMap((s) => s.location ?? [])), (name) => ({ name, look: "", lighting: "" }));
  const written = (n: number) => have.episodes.some((e) => e.season === file.season && e.number === n && e.scenes > 0);
  return { file, addPeople, addPlaces, renames, fresh: file.episodes.filter((e) => !written(e.number)).map((e) => e.number), taken: file.episodes.filter((e) => written(e.number)).map((e) => e.number) };
}
