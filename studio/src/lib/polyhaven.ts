import "server-only";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import type { SetId } from "./recipe";

/**
 * Free scanned surfaces and skies from Poly Haven (CC0). Their live API may be used with a visible credit
 * and an honest program name: polyhaven.com/our-api. Files are kept, so each one is downloaded once.
 */
const API = "https://api.polyhaven.com";
const HEADERS = { "user-agent": "FlimzaStudio/1.0" };
const DIR = path.join(process.env.STUDIO_DATA_DIR ?? path.join(process.cwd(), ".data"), "polyhaven");

type File = { url: string; md5: string };
type Files = Record<string, Record<string, Record<string, File>>>;
export type Surface = { color?: string; rough?: string; height?: string };

const WANTED: Record<SetId, { kind: "stone" | "wood" | "marble"; words: string[] }[]> = {
  castle: [{ kind: "stone", words: ["castle", "medieval", "stone wall"] }],
  hall: [{ kind: "stone", words: ["castle", "medieval", "stone wall"] }],
  office: [{ kind: "wood", words: ["dark wood", "wood"] }],
  city: [], forest: [], mountains: [], sea: [], club: [],
};

async function json<T>(url: string): Promise<T> {
  const file = path.join(DIR, `${createHash("sha1").update(url).digest("hex")}.json`);
  const kept = await fs.readFile(file, "utf8").catch(() => null);
  if (kept) return JSON.parse(kept) as T;
  const r = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw new Error(`Poly Haven answered with error ${r.status}`);
  const body = await r.text();
  await fs.mkdir(DIR, { recursive: true });
  await fs.writeFile(file, body);
  return JSON.parse(body) as T;
}

async function keep(f: File) {
  const file = path.join(DIR, path.basename(new URL(f.url).pathname));
  if (await fs.stat(file).then(() => true, () => false)) return file;
  if (!f.url.startsWith("https://dl.polyhaven.org/")) throw new Error("Unexpected download address");
  const r = await fetch(f.url, { headers: HEADERS, signal: AbortSignal.timeout(90_000) });
  if (!r.ok) throw new Error(`Poly Haven answered with error ${r.status}`);
  const body = Buffer.from(await r.arrayBuffer());
  if (createHash("md5").update(body).digest("hex") !== f.md5) throw new Error("The download is damaged");
  await fs.writeFile(`${file}.part`, body);
  await fs.rename(`${file}.part`, file);
  return file;
}

/** Surfaces for a set, by kind. Empty when nothing fits, and the set then uses its own drawn materials. */
export async function surfacesFor(set: SetId): Promise<Record<string, Surface>> {
  const out: Record<string, Surface> = {};
  for (const w of WANTED[set]) {
    const all = await json<Record<string, { name: string; tags: string[]; categories: string[]; download_count: number }>>(`${API}/assets?type=textures`);
    const fits = (a: { name: string; tags: string[]; categories: string[] }, word: string) => word.split(" ").every((x) => [a.name, ...a.tags, ...a.categories].join(" ").toLowerCase().includes(x));
    const slug = w.words.map((word) => Object.entries(all).filter(([, a]) => fits(a, word)).sort((a, b) => b[1].download_count - a[1].download_count)[0]?.[0]).find(Boolean);
    if (!slug) continue;
    const files = await json<Files>(`${API}/files/${encodeURIComponent(slug)}`);
    const map = (names: string[]) => names.map((n) => files[n]?.["2k"]?.jpg).find(Boolean);
    const [color, rough, height] = [map(["Diffuse", "diffuse", "col"]), map(["Rough", "rough"]), map(["Displacement", "disp"])];
    if (!color) continue;
    out[w.kind] = { color: await keep(color), ...(rough ? { rough: await keep(rough) } : {}), ...(height ? { height: await keep(height) } : {}) };
  }
  return out;
}
