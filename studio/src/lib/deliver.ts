import "server-only";
import { eq } from "drizzle-orm";
import { needKey, SITE } from "./connections";
import { getDb, schema } from "./db";
import { get, str } from "./providers";
import { load } from "./storage";
import { subtitleFiles } from "./translate";

async function post(path: string, key: string, body: unknown) {
  let r: Response;
  try {
    r = await fetch(`${SITE}${path}`, { method: "POST", headers: { authorization: `Bearer ${key}`, "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(60_000), cache: "no-store" });
  } catch {
    throw new Error("Flimza could not be reached. Try again.");
  }
  const data: unknown = await r.json().catch(() => null);
  if (!r.ok) throw new Error(r.status === 401 ? "Flimza did not accept the key" : str(get(data, "error")) || `Flimza answered with error ${r.status}`);
  return data;
}

/** Sends a finished episode to Theater Suite as a draft. Nothing is published: that stays a decision on the site. */
export async function deliver(episodeId: string): Promise<{ review: string; replaced: boolean; languages: string[] }> {
  const db = await getDb();
  const [row] = await db.select({ episode: schema.episode, season: schema.season, cut: schema.cut }).from(schema.episode).innerJoin(schema.season, eq(schema.season.id, schema.episode.seasonId)).innerJoin(schema.cut, eq(schema.cut.episodeId, schema.episode.id)).where(eq(schema.episode.id, episodeId));
  const done = row?.cut.finished;
  if (!done) throw new Error("Make the episode first");
  if (!done.webKey) throw new Error("This file was made before the studio could send episodes. Make the episode again.");
  if (!row.season.site) throw new Error("Write which series on Flimza this season belongs to");
  const key = await needKey("flimza");
  const files = [{ kind: "video", name: `episode-${row.episode.number}.mp4`, type: "video/mp4", from: done.webKey }, ...(done.posterKey ? [{ kind: "thumbnail", name: `episode-${row.episode.number}.jpg`, type: "image/jpeg", from: done.posterKey }] : [])];
  const places = get(await post("/api/studio/uploads", key, { files: files.map(({ kind, name, type }) => ({ kind, name, type })) }), "files") as unknown[] | undefined;
  const urls: Record<string, string> = {};
  for (const [i, f] of files.entries()) {
    const p = places?.[i];
    const to = str(get(p, "uploadUrl"));
    if (!to.startsWith("https://") && !(SITE.startsWith("http://") && to.startsWith("http://"))) throw new Error("Flimza gave no place for the files");
    const r = await fetch(to, { method: str(get(p, "method")) || "PUT", headers: { "content-type": f.type, ...((get(p, "headers") ?? {}) as Record<string, string>) }, body: new Uint8Array(await load(f.from)), signal: AbortSignal.timeout(300_000) }).catch(() => null);
    if (!r?.ok) throw new Error(`The ${f.kind} could not be uploaded${r ? ` (${r.status}). ${(await r.text().catch(() => "")).slice(0, 160)}` : ". Check the connection."}`);
    urls[f.kind] = str(get(p, "url"));
  }
  const subtitles = await subtitleFiles(episodeId);
  const answer = await post("/api/studio/episodes", key, {
    series: row.season.site, episode: row.episode.number, title: row.episode.title, description: row.episode.hook, seconds: Math.round(done.seconds * 10) / 10,
    video: urls.video, ...(urls.thumbnail ? { thumbnail: urls.thumbnail } : {}), subtitles,
  });
  const review = str(get(answer, "review"));
  const link = review.startsWith("http") ? review : `${SITE}${review}`;
  const languages = subtitles.map((s) => s.lang);
  await db.update(schema.cut).set({ sent: { at: new Date().toISOString(), fileKey: done.fileKey, review: link, languages } }).where(eq(schema.cut.episodeId, episodeId));
  return { review: link, replaced: get(answer, "replaced") === true, languages };
}
