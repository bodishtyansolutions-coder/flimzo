import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { getDb, newId, schema, type DB } from "./db";
import type { Version } from "./db/schema";
import { current, finder, put } from "./room";
import { planImport } from "./script-file";

/** Loads finished scripts. A script that is replaced stays available under "Go back" on its episode. */
export async function importFile(seriesId: string, files: string, replace: boolean) {
  const db = await getDb();
  return db.transaction(async (t) => {
    const tx = t as unknown as DB;
    const seasons = await tx.select().from(schema.season).where(eq(schema.season.seriesId, seriesId));
    const looks = await tx.select().from(schema.asset).where(eq(schema.asset.seriesId, seriesId));
    const of = (type: "character" | "location") => looks.filter((a) => a.type === type);
    const old = seasons.length ? await tx.select().from(schema.episode).where(inArray(schema.episode.seasonId, seasons.map((s) => s.id))) : [];
    const scenes = old.length ? await tx.select({ episodeId: schema.scene.episodeId }).from(schema.scene).where(inArray(schema.scene.episodeId, old.map((e) => e.id))) : [];
    const plan = planImport(z.array(z.string()).min(1).max(60).parse(JSON.parse(files)), {
      people: of("character"), places: of("location"), seasons: seasons.map((s) => s.number),
      episodes: old.map((e) => ({ season: seasons.find((s) => s.id === e.seasonId)!.number, number: e.number, scenes: scenes.filter((s) => s.episodeId === e.id).length })),
    });
    const season = seasons.find((s) => s.number === plan.file.season)!;
    const wanted = plan.file.episodes.filter((e) => replace || plan.fresh.includes(e.number));
    const here = old.filter((e) => e.seasonId === season.id && wanted.some((w) => w.number === e.number));
    if (here.length) {
      const [busy] = await tx.select().from(schema.review).where(and(inArray(schema.review.episodeId, here.map((e) => e.id)), eq(schema.review.state, "working")));
      if (busy) throw new Error(`The writing team is working on episode ${here.find((e) => e.id === busy.episodeId)!.number}. Stop it first.`);
    }

    for (const r of plan.renames) {
      const a = looks.find((x) => x.name === r.from)!;
      await tx.update(schema.asset).set({ name: r.to }).where(eq(schema.asset.id, a.id));
      a.name = r.to;
    }
    const made = [
      ...plan.addPeople.map(({ name, role, look, voice }) => ({ type: "character" as const, name, role, look, voice, lighting: "" })),
      ...plan.addPlaces.map(({ name, look, lighting }) => ({ type: "location" as const, name, look, lighting, role: "", voice: "" })),
    ].map((a, i) => ({ ...a, id: newId("ast"), seriesId, createdAt: new Date(Date.now() + i) }));
    if (made.length) looks.push(...(await tx.insert(schema.asset).values(made).returning()));
    const who = finder(of("character")), where = finder(of("location"));

    for (const e of wanted) {
      const was = here.find((x) => x.number === e.number);
      const before = was && (await current(tx, was.id));
      const episodeId = was?.id ?? newId("ep");
      if (!was) await tx.insert(schema.episode).values({ id: episodeId, seasonId: season.id, number: e.number, title: e.title });
      const version: Version = {
        title: e.title, hook: e.hook, outline: e.outline, cliffhanger: e.cliffhanger,
        // a file with only outlines never empties a script
        scenes: e.scenes.length ? e.scenes.map((s) => ({ title: s.title, time: s.time, locationId: where(s.location), lines: s.lines.map(({ kind, text, character }) => { const c = who(character); return { kind, text, ...(c ? { characterId: c } : {}) }; }) })) : (before?.scenes ?? []),
      };
      await put(tx, episodeId, version);
      const cast = [...new Set([...e.cast.map(who), ...version.scenes.flatMap((s) => s.lines.map((l) => l.characterId ?? null))])].filter((x) => x !== null);
      await tx.delete(schema.episodeCast).where(eq(schema.episodeCast.episodeId, episodeId));
      if (cast.length) await tx.insert(schema.episodeCast).values(cast.map((assetId) => ({ episodeId, assetId })));
      if (before && (before.scenes.length || before.outline)) {
        const row = { state: "done" as const, mode: "read" as const, step: "read" as const, round: 1, draft: null, readings: {}, first: null, best: null, using: "best" as const, before, note: "", swappedAt: new Date() };
        await tx.insert(schema.review).values({ episodeId, ...row }).onConflictDoUpdate({ target: schema.review.episodeId, set: row });
      }
    }
    const last = Math.max(season.planned, ...wanted.map((e) => e.number));
    if (last > season.planned) await tx.update(schema.season).set({ planned: last }).where(eq(schema.season.id, season.id));
    return `${wanted.length} ${wanted.length === 1 ? "episode" : "episodes"} loaded`;
  });
}
