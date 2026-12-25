import "server-only";
import { desc, eq, isNotNull, sql } from "drizzle-orm";
import sharp from "sharp";
import { getDb, newId, schema } from "./db";
import type { ShotPicture } from "./db/schema";
import type { Direction, Lighting, Palette } from "./direction";
import { references, styleOf } from "./engine";
import { findFaces, scorePeople } from "./faces";
import { PICTURE_USD, type VideoModel } from "./models";
import { writePrompt } from "./prompt";
import { makePicture, Refused } from "./providers";
import { book, unbook } from "./settings";
import { drop, load, mediaUrl, save } from "./storage";
import { lastFrameOf } from "./video";

export type LibraryPicture = { id: string; name: string; source: "upload" | "made" | "frame"; fileKey: string; url: string; faceScore: number | null; liked: boolean };
export type LibraryClip = { takeId: string; name: string; video: string; poster: string | null; liked: boolean };
export type Library = { pictures: LibraryPicture[]; clips: LibraryClip[] };

export async function getLibrary(): Promise<Library> {
  const db = await getDb();
  const pictures = await db.select().from(schema.picture).orderBy(desc(schema.picture.createdAt)).limit(200);
  const clips = await db
    .select({ take: schema.take, number: schema.shot.number, title: schema.batch.title })
    .from(schema.take)
    .innerJoin(schema.shot, eq(schema.shot.id, schema.take.shotId))
    .innerJoin(schema.batch, eq(schema.batch.id, schema.shot.batchId))
    .where(isNotNull(schema.take.videoKey))
    .orderBy(desc(schema.take.startedAt))
    .limit(100);
  return {
    pictures: pictures.map((p) => ({ id: p.id, name: p.name, source: p.source, fileKey: p.fileKey, url: mediaUrl(p.fileKey)!, faceScore: p.faceScore, liked: p.liked })),
    clips: clips.map((c) => ({ takeId: c.take.id, name: `${c.title}, ${c.number}`, video: mediaUrl(c.take.videoKey)!, poster: mediaUrl(c.take.posterKey), liked: c.take.liked })),
  };
}

async function store(body: Buffer, name: string, source: LibraryPicture["source"], faceScore: number | null = null) {
  let jpg: Buffer;
  try {
    jpg = await sharp(body, { limitInputPixels: 80_000_000 }).rotate().resize(2048, 2048, { fit: "inside", withoutEnlargement: true }).flatten({ background: "#000" }).jpeg({ quality: 93 }).toBuffer();
  } catch {
    throw new Error("This file is not a picture the studio can read. Use JPG, PNG or WebP.");
  }
  const { width = 0, height = 0 } = await sharp(jpg).metadata();
  if (Math.min(width, height) < 256) throw new Error("This picture is too small. It needs at least 256 pixels on each side.");
  const id = newId("pic");
  const fileKey = await save(`pictures/${id}.jpg`, jpg);
  await (await getDb()).insert(schema.picture).values({ id, name: name.slice(0, 120) || "Picture", source, fileKey, faceScore });
  return id;
}

export const addUpload = (name: string, body: Buffer) => store(body, name.replace(/\.[a-z0-9]+$/i, ""), "upload");

export async function removeUpload(id: string) {
  const db = await getDb();
  const [p] = await db.select().from(schema.picture).where(eq(schema.picture.id, id));
  if (!p) return;
  // shots keep pointing at the file, so that they can be made again
  const used = await db.select({ id: schema.shot.id }).from(schema.shot).where(sql`${schema.shot.pictures} @> ${JSON.stringify([{ fileKey: p.fileKey }])}::jsonb`).limit(1);
  await db.delete(schema.picture).where(eq(schema.picture.id, id));
  if (!used.length) await drop(p.fileKey);
}

/** Saves the last frame of a clip, so the next shot can start exactly there. */
export async function endOf(takeId: string) {
  const db = await getDb();
  const [t] = await db.select({ videoKey: schema.take.videoKey, number: schema.shot.number, title: schema.batch.title }).from(schema.take).innerJoin(schema.shot, eq(schema.shot.id, schema.take.shotId)).innerJoin(schema.batch, eq(schema.batch.id, schema.shot.batchId)).where(eq(schema.take.id, takeId));
  if (!t?.videoKey) throw new Error("This clip is no longer there");
  const name = `End of ${t.title}, ${t.number}`;
  const id = await store(await lastFrameOf(await load(t.videoKey)), name, "frame");
  return { id, picture: { fileKey: `pictures/${id}.jpg`, name: name.slice(0, 120), use: "start" as const } };
}

const SIZES: Record<string, string> = { "9:16": "1080x1920", "16:9": "1920x1080", "1:1": "1440x1440" };
const PICTURES = { provider: "meta", maxPictures: 10, maxVoices: 0 } as VideoModel;

/** Makes pictures of a shot before it is filmed. Each one is booked and checked for the right faces. */
export async function makeStills(v: { prompt: string; ratio: string; count: number; seriesId: string | null; assetIds: string[]; direction: Direction; pictures: ShotPicture[] }) {
  const db = await getDb();
  const refs = await references(db, v.assetIds);
  const { prompt, pictures } = writePrompt(v.prompt, await styleOf(db, v.seriesId ?? undefined), refs, PICTURES, { direction: v.direction, pictures: v.pictures.map((p) => (p.use === "start" ? { ...p, use: "look" as const } : p)), still: true });
  const people = refs.flatMap((r) => (r.type === "character" && r.face ? [{ assetId: r.id, name: r.name, face: r.face }] : []));
  const made = await Promise.allSettled(
    Array.from({ length: v.count }, async () => {
      const booking = await book({ provider: "meta", kind: "picture", usd: PICTURE_USD });
      if ("stop" in booking) throw new Error(booking.stop);
      let body: Buffer;
      try {
        body = await makePicture(`One frame of a film.\n${prompt}`, pictures, SIZES[v.ratio]);
      } catch (e) {
        if (e instanceof Refused) await unbook(booking.id);
        throw e;
      }
      const known = people.length ? scorePeople([await findFaces(body)], people).flatMap((f) => (f.score === null ? [] : [f.score])) : [];
      return store(body, v.prompt.replace(/@/g, "").slice(0, 80), "made", known.length ? Math.min(...known) : null);
    }),
  );
  const good = made.filter((x) => x.status === "fulfilled").length;
  const bad = made.find((x) => x.status === "rejected");
  if (!good && bad) throw bad.reason;
  return { message: bad ? `${good} of ${v.count} pictures made. ${bad.reason instanceof Error ? bad.reason.message : ""}` : `${good} ${good === 1 ? "picture" : "pictures"} made` };
}

export async function getPresets(): Promise<{ palettes: Palette[]; lightings: Lighting[] }> {
  const rows = await (await getDb()).select().from(schema.preset).orderBy(desc(schema.preset.createdAt));
  return { palettes: rows.flatMap((r) => ("colors" in r.value ? [r.value] : [])), lightings: rows.flatMap((r) => ("lights" in r.value ? [r.value] : [])) };
}
