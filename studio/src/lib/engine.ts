import "server-only";
import { and, asc, eq, inArray, lt, ne, sql } from "drizzle-orm";
import { getDb, newId, schema, type DB } from "./db";
import type { Earlier, ShotStatus } from "./db/schema";
import { findFaces, SAME_PERSON, scorePeople } from "./faces";
import { getModel, priceOf } from "./models";
import { earlierShots, roomForEarlier, writePrompt, type Reference } from "./prompt";
import { recipeFor, type Recipe } from "./recipe";
import { adapterFor, Refused } from "./providers";
import { book, getLimits, unbook } from "./settings";
import { load, save } from "./storage";
import { framesOf } from "./video";

type Shot = typeof schema.shot.$inferSelect;
type Take = typeof schema.take.$inferSelect;
const later = (seconds: number) => new Date(Date.now() + seconds * 1000);
export const ACTIVE: ShotStatus[] = ["waiting", "sending", "rendering", "checking"];

/** Locked people and places of a shot, in order, with their pictures. */
export async function references(db: DB, ids: string[]): Promise<(Reference & { face: number[] | null; recipe: Partial<Recipe> | null; locked: boolean; seriesId: string })[]> {
  if (!ids.length) return [];
  const assets = await db.select().from(schema.asset).where(inArray(schema.asset.id, ids));
  const images = await db.select().from(schema.assetImage).where(inArray(schema.assetImage.assetId, ids)).orderBy(asc(schema.assetImage.createdAt));
  return ids.flatMap((id) => {
    const a = assets.find((x) => x.id === id);
    if (!a) return [];
    return [{ ...a, locked: Boolean(a.lockedAt), images: images.filter((i) => i.assetId === id).map((i) => ({ kind: i.kind, fileKey: i.fileKey })) }];
  });
}

export async function styleOf(db: DB, seriesId: string | undefined) {
  if (!seriesId) return "";
  const [s] = await db.select({ style: schema.series.style }).from(schema.series).where(eq(schema.series.id, seriesId));
  return s?.style ?? "";
}

/** Changes a shot unless you stopped it in the meantime. */
async function update(id: string, set: Partial<Shot>) {
  await (await getDb()).update(schema.shot).set({ lockedUntil: null, ...set }).where(and(eq(schema.shot.id, id), ne(schema.shot.status, "stopped")));
}
const endTake = async (id: string, set: Partial<Take>) => (await getDb()).update(schema.take).set({ finishedAt: new Date(), ...set }).where(eq(schema.take.id, id));

async function tryAgainOrAsk(shot: Shot, message: string, retry: boolean) {
  if (retry && shot.tries < shot.maxTries) return update(shot.id, { status: "waiting", note: `${message}. Trying again.`, nextAt: later(5) });
  const db = await getDb();
  // offer the closest take, so there is something to look at
  const takes = await db.select().from(schema.take).where(eq(schema.take.shotId, shot.id));
  const best = takes.filter((t) => t.videoKey).sort((a, b) => (b.faceScore ?? -1) - (a.faceScore ?? -1))[0];
  await update(shot.id, { status: best ? "needs_you" : "failed", takeId: best?.id ?? null, note: message, finishedAt: new Date() });
}

async function jobFor(shot: Shot) {
  const db = await getDb();
  const m = getModel(shot.model);
  const refs = await references(db, shot.assetIds);
  const open = refs.filter((r) => !r.locked);
  const text = writePrompt(shot.prompt, await styleOf(db, shot.seriesId ?? refs[0]?.seriesId), refs, m, { direction: shot.direction, pictures: shot.pictures, earlier: shot.earlier });
  return { m, refs, open, job: { ...text, seconds: shot.seconds, ratio: shot.ratio, silent: shot.direction.sound === "off", recipe: m.provider === "blender" ? (shot.recipe ?? recipeFor(shot.prompt, refs.find((r) => r.type === "location")?.recipe ?? null, shot.direction)) : null } };
}

/** Pictures of the earlier shots this one should match, or the number of the shot it has to wait for. */
async function recall(shot: Shot): Promise<{ earlier: Earlier[] } | { waitFor: number }> {
  if (!shot.remember || shot.number < 2) return { earlier: [] };
  const db = await getDb();
  const before = await db.select().from(schema.shot).where(and(eq(schema.shot.batchId, shot.batchId), lt(schema.shot.number, shot.number)));
  const takes = await db.select({ shotId: schema.take.shotId, id: schema.take.id, posterKey: schema.take.posterKey }).from(schema.take).where(inArray(schema.take.shotId, before.map((s) => s.id)));
  const poster = (s: Shot) => takes.find((t) => t.id === s.takeId)?.posterKey;
  // a shot that failed or is waiting for you is passed over, so one bad shot can't hold up or spoil the rest
  const usable = before.filter((s) => (s.status === "done" ? poster(s) : ACTIVE.includes(s.status)));
  const picks = earlierShots(usable, shot).slice(0, roomForEarlier(getModel(shot.model).maxPictures, shot.pictures.length, shot.assetIds.length));
  const found = picks.map((p) => ({ ...p, from: usable.find((s) => s.number === p.shot)! }));
  const open = found.find((p) => p.from.status !== "done");
  if (open) return { waitFor: open.shot };
  return { earlier: found.map(({ from, ...p }) => ({ ...p, fileKey: poster(from)! })) };
}

async function send(waiting: Shot) {
  const db = await getDb();
  const known = await recall(waiting);
  if ("waitFor" in known) return update(waiting.id, { note: `Waits for shot ${known.waitFor}, to match it`, nextAt: later(waiting.model === "practice" ? 1 : 5) });
  const shot = { ...waiting, earlier: known.earlier };
  const { m, open, job } = await jobFor(shot);
  if (open.length) return update(shot.id, { note: `Lock ${open.map((o) => o.name).join(" and ")} first`, nextAt: later(30) });
  const usd = priceOf(m, shot.seconds, job.pictures.length);
  const takeId = newId("take");
  const booking = await book({ provider: m.provider, kind: "video", usd, takeId });
  if ("stop" in booking) return update(shot.id, { note: booking.stop, nextAt: later(30) });

  const number = shot.tries + 1;
  await db.insert(schema.take).values({ id: takeId, shotId: shot.id, number, model: m.id, usd });
  // from here on, a crash leaves the shot in "sending", and it is never sent twice on its own
  const [mine] = await db.update(schema.shot).set({ status: "sending", tries: number, takeId, note: "", earlier: shot.earlier }).where(and(eq(schema.shot.id, shot.id), eq(schema.shot.status, "waiting"))).returning();
  if (!mine) {
    await unbook(booking.id);
    return void (await db.delete(schema.take).where(eq(schema.take.id, takeId)));
  }
  try {
    const jobId = await adapterFor(m).start(m, job);
    await db.update(schema.take).set({ jobId, status: "rendering", progress: 0 }).where(eq(schema.take.id, takeId));
    await update(shot.id, { status: "rendering", nextAt: later(m.provider === "practice" ? 1 : 10) });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Sending failed";
    if (e instanceof Refused) {
      await unbook(booking.id);
      if (e.retry) {
        // the service is only busy: wait a minute, without using up a try
        await update(shot.id, { status: "waiting", tries: shot.tries, takeId: shot.takeId, note: `${message}. Trying again soon.`, nextAt: later(60) });
        return void (await db.delete(schema.take).where(eq(schema.take.id, takeId)));
      }
      await endTake(takeId, { status: "failed", usd: 0, error: message });
      return tryAgainOrAsk(mine, message, false);
    }
    await endTake(takeId, { status: "unknown", error: message });
    await update(shot.id, { status: "failed", note: "The connection broke while sending. It may have been charged, so it was not sent again.", finishedAt: new Date() });
  }
}

/** Looks at a finished clip: who is in it, how close their faces are, and which picture stands for it. */
export async function examine(video: Buffer, people: { assetId: string; name: string; face: number[] }[]) {
  const frames = await framesOf(video);
  const seen: Awaited<ReturnType<typeof findFaces>>[] = [];
  if (people.length) for (const f of frames) seen.push(await findFaces(f));
  const faces = scorePeople(seen, people);
  // the picture that stands for this clip, also for later shots, shows as many of its people as possible; else the middle
  const shows = frames.map((_, i) => (seen[i] ? scorePeople([seen[i]], people).filter((p) => p.score !== null && p.score >= SAME_PERSON).length : 0));
  const middle = Math.floor(frames.length / 2);
  const best = shows[middle] === Math.max(...shows) ? middle : shows.indexOf(Math.max(...shows));
  const known = faces.flatMap((f) => (f.score === null ? [] : [f.score]));
  return { poster: frames[best], faces, faceScore: known.length ? Math.min(...known) : null };
}

async function follow(shot: Shot) {
  const db = await getDb();
  const [take] = await db.select().from(schema.take).where(eq(schema.take.id, shot.takeId ?? ""));
  if (!take?.jobId) return update(shot.id, { status: "failed", note: "The job number was lost", finishedAt: new Date() });
  const { m, refs, job } = await jobFor(shot);
  const wait = m.provider === "practice" ? 1 : m.provider === "blender" ? 3 : 10;

  let videoKey = take.videoKey;
  let video: Buffer;
  if (videoKey) video = await load(videoKey);
  else {
    let p;
    try {
      p = await adapterFor(m).check(m, take.jobId, job);
    } catch (e) {
      // the clip may still be fine: keep asking for two hours, then hand over
      if (Date.now() - take.startedAt.getTime() < 2 * 3600e3) return update(shot.id, { note: `Can't reach the service: ${e instanceof Error ? e.message : "unknown"}`, nextAt: later(30) });
      await endTake(take.id, { status: "unknown", error: "No answer for two hours" });
      return update(shot.id, { status: "failed", note: "The service stopped answering", finishedAt: new Date() });
    }
    if (p.state === "running") {
      await db.update(schema.take).set({ progress: p.progress }).where(eq(schema.take.id, take.id));
      return update(shot.id, { note: p.note ?? "", nextAt: later(wait) });
    }
    if (p.state === "failed") {
      await endTake(take.id, { status: "failed", error: p.message });
      return tryAgainOrAsk(shot, p.message, p.retry);
    }
    video = p.video;
    if (p.usd !== undefined) {
      take.usd = p.usd;
      await db.update(schema.take).set({ usd: p.usd }).where(eq(schema.take.id, take.id));
      await db.update(schema.spend).set({ usd: p.usd }).where(eq(schema.spend.takeId, take.id));
    }
    videoKey = await save(`clips/${take.id}.mp4`, video);
    await db.update(schema.take).set({ videoKey, status: "checking", progress: 100 }).where(eq(schema.take.id, take.id));
    await adapterFor(m).release?.(take.jobId);
    await db.update(schema.shot).set({ status: "checking", note: "" }).where(and(eq(schema.shot.id, shot.id), eq(schema.shot.status, "rendering")));
  }

  let people = refs.flatMap((r) => (r.type === "character" && r.face ? [{ assetId: r.id, name: r.name, face: r.face }] : []));
  if (m.provider === "practice") people = people.slice(0, 1); // a practice clip only shows the first picture
  const { poster, faces, faceScore } = await examine(video, people);
  const posterKey = await save(`posters/${take.id}.jpg`, poster);
  const { faceMin } = await getLimits();
  const good = faceScore === null || faceScore >= faceMin;
  await endTake(take.id, { status: good ? "good" : "face_mismatch", posterKey, faces, faceScore });
  if (good) return update(shot.id, { status: "done", takeId: take.id, note: people.length && faceScore === null ? "No face visible, so it was not compared" : "", finishedAt: new Date() });
  const off = faces.filter((f) => f.score !== null && f.score < faceMin).map((f) => f.name);
  return tryAgainOrAsk(shot, `The face doesn't match ${off.join(" and ")}`, true);
}

/** Moves every shot that is due one step forward. Safe to call from several places at once. */
export async function tick(limit = 4) {
  const db = await getDb();
  const due = db
    .select({ id: schema.shot.id })
    .from(schema.shot)
    .where(sql`${schema.shot.status} in ('waiting','sending','rendering','checking')
      and not (${schema.shot.paused} and ${schema.shot.status} = 'waiting')
      and ${schema.shot.nextAt} <= now()
      and (${schema.shot.lockedUntil} is null or ${schema.shot.lockedUntil} < now())`)
    .orderBy(asc(schema.shot.nextAt), asc(schema.shot.number))
    .limit(limit)
    .for("update", { skipLocked: true });
  const shots = await db.update(schema.shot).set({ lockedUntil: sql`now() + interval '5 minutes'` }).where(inArray(schema.shot.id, due)).returning();
  await Promise.all(
    shots.map(async (s) => {
      try {
        if (s.status === "waiting") await send(s);
        else if (s.status === "sending") {
          if (s.takeId) await endTake(s.takeId, { status: "unknown", error: "Interrupted while sending" });
          await update(s.id, { status: "failed", note: "Interrupted while sending. It may have been charged, so it was not sent again.", finishedAt: new Date() });
        } else await follow(s);
      } catch (e) {
        console.error("shot", s.id, e);
        await update(s.id, { note: e instanceof Error ? e.message : "Something went wrong", nextAt: later(30) }).catch(() => {});
      }
    }),
  );
  return shots.length;
}
