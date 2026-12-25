import "server-only";
import { asc, eq } from "drizzle-orm";
import fs from "node:fs/promises";
import sharp from "sharp";
import { lookAt, startRender, stopRender } from "./blender";
import { getDb, newId, schema } from "./db";
import { average, findFaces, SAME_PERSON, similarity } from "./faces";
import { PICTURE_USD } from "./models";
import { CHARACTER_VIEWS, LOCATION_VIEWS } from "./prompt";
import { recipeFor, VIEWS } from "./recipe";
import { makePicture, Refused } from "./providers";
import { book, unbook } from "./settings";
import { drop, save } from "./storage";

const viewsOf = (type: string): readonly string[] => (type === "character" ? CHARACTER_VIEWS : LOCATION_VIEWS);

async function openAsset(id: string) {
  const db = await getDb();
  const [a] = await db.select().from(schema.asset).where(eq(schema.asset.id, id));
  if (!a) throw new Error("It no longer exists");
  if (a.lockedAt) throw new Error(`${a.name} is locked. Unlock first to change anything.`);
  const images = await db.select().from(schema.assetImage).where(eq(schema.assetImage.assetId, id)).orderBy(asc(schema.assetImage.createdAt));
  return { db, a, images };
}

/** Stores a picture, finds the face in it, and compares it with the front picture. */
export async function addPicture(assetId: string, kind: string, body: Buffer) {
  const { db, a, images } = await openAsset(assetId);
  if (!viewsOf(a.type).includes(kind)) throw new Error("Choose which view this is");
  if (images.length >= 12) throw new Error("12 pictures are enough. Remove one first.");
  let jpg: Buffer;
  try {
    // one clean format for every service, without camera data such as the place it was taken
    jpg = await sharp(body, { limitInputPixels: 80_000_000 }).rotate().resize(2048, 2048, { fit: "inside", withoutEnlargement: true }).flatten({ background: "#000" }).jpeg({ quality: 93 }).toBuffer();
  } catch {
    throw new Error("This file is not a picture the studio can read. Use JPG, PNG or WebP.");
  }
  const { width = 0, height = 0 } = await sharp(jpg).metadata();
  if (Math.min(width, height) < 256) throw new Error("This picture is too small. It needs at least 256 pixels on each side.");
  const face = a.type === "character" ? ((await findFaces(jpg))[0]?.vector ?? null) : null;
  if (kind === "Front" && !face) throw new Error("No clear face found. The front picture must show the face well.");
  const id = newId("img");
  const fileKey = await save(`pictures/${id}.jpg`, jpg);
  await db.insert(schema.assetImage).values({ id, assetId, kind, fileKey, face });
  await compareAll(assetId);
}

/** Every picture gets its likeness to the first front picture. */
async function compareAll(assetId: string) {
  const db = await getDb();
  const images = await db.select().from(schema.assetImage).where(eq(schema.assetImage.assetId, assetId)).orderBy(asc(schema.assetImage.createdAt));
  const front = images.find((i) => i.kind === "Front" && i.face);
  for (const i of images) {
    const match = front?.face && i.face && i.id !== front.id ? Math.round(similarity(front.face, i.face) * 1000) / 1000 : null;
    if (match !== i.match) await db.update(schema.assetImage).set({ match }).where(eq(schema.assetImage.id, i.id));
  }
}

export async function removePicture(imageId: string) {
  const [img] = await (await getDb()).select().from(schema.assetImage).where(eq(schema.assetImage.id, imageId));
  if (!img) return;
  const { db } = await openAsset(img.assetId);
  await db.delete(schema.assetImage).where(eq(schema.assetImage.id, imageId));
  await drop(img.fileKey);
  await compareAll(img.assetId);
}

export async function setVoice(assetId: string, body: Buffer) {
  const { db, a } = await openAsset(assetId);
  const head = body.subarray(0, 12);
  const wav = head.toString("latin1", 0, 4) === "RIFF" && head.toString("latin1", 8, 12) === "WAVE";
  const mp3 = head.toString("latin1", 0, 3) === "ID3" || (head[0] === 0xff && (head[1] & 0xe0) === 0xe0);
  if (!wav && !mp3) throw new Error("Use an MP3 or WAV file, 2 to 15 seconds long");
  const voiceKey = await save(`voices/${newId("voice")}.${wav ? "wav" : "mp3"}`, body);
  await db.update(schema.asset).set({ voiceKey, voiceModel: null }).where(eq(schema.asset.id, assetId));
  if (a.voiceKey) await drop(a.voiceKey);
}

const VIEW_TEXT: Record<string, string> = {
  Front: "Head and shoulders, facing the camera straight on, neutral expression.",
  Side: "Head and shoulders, exact side profile, neutral expression.",
  "Full body": "Full body from head to feet, standing, facing the camera.",
  Expression: "Head and shoulders, facing the camera, strong emotion on the face.",
  Costume: "Full body in the costume, standing, facing the camera.",
  Wide: "Wide view of the whole place from the entrance.",
  Reverse: "The same place seen from the opposite side, looking back to the entrance.",
  Left: "The same place, camera turned to the left wall.",
  Right: "The same place, camera turned to the right wall.",
  Detail: "Close view of the most typical object or corner of the same place.",
};

/** Makes one view with Muse Image 2, using the pictures already there so it stays the same person or place. */
export async function drawPicture(assetId: string, kind: string, extra: string) {
  const { db, a, images } = await openAsset(assetId);
  if (!viewsOf(a.type).includes(kind)) throw new Error("Choose which view this is");
  const [s] = await db.select().from(schema.series).where(eq(schema.series.id, a.seriesId));
  const person = a.type === "character";
  if (!images.length && kind !== viewsOf(a.type)[0]) throw new Error(`Start with the ${viewsOf(a.type)[0].toLowerCase()} view. The others are made from it.`);
  const known = images.length ? (person ? "Exactly the same person as in the pictures: same face, hair, age and build." : "Exactly the same place as in the pictures: same walls, furniture, windows and materials.") : "";
  const prompt = [
    person ? `Photo of an invented adult character for a film, not resembling any real person: ${a.name}, ${a.role}.` : `Film location, empty, no people: ${a.name}.`,
    a.look, person ? "" : `Light: ${a.lighting}`, VIEW_TEXT[kind], extra, known,
    person ? "Plain dark grey studio background, soft even light." : "",
    `Realistic photograph, natural skin and materials, sharp detail. ${s?.style ?? ""} No text.`,
  ].filter(Boolean).join(" ");
  const booking = await book({ provider: "meta", kind: "picture", usd: PICTURE_USD });
  if ("stop" in booking) throw new Error(booking.stop);
  let picture: Buffer;
  try {
    picture = await makePicture(prompt, images.map((i) => i.fileKey), "1080x1920");
  } catch (e) {
    if (e instanceof Refused) await unbook(booking.id);
    throw e;
  }
  await addPicture(assetId, kind, picture);
}

/** Films one view of a location in Blender, on this computer and for free. */
export async function buildPicture(assetId: string, kind: string) {
  const { a } = await openAsset(assetId);
  if (!a.recipe) throw new Error("Choose what Blender should build first");
  if (!(kind in VIEWS)) throw new Error("Choose which view this is");
  const recipe = recipeFor("", a.recipe)!;
  const job = newId("bl");
  try {
    await startRender(job, { recipe: { ...recipe, time: a.recipe.time ?? recipe.time, view: { move: "static", lens: "wide", ...VIEWS[kind as keyof typeof VIEWS] } }, seconds: 4, ratio: "9:16", still: true });
    for (const end = Date.now() + 12 * 60e3; Date.now() < end; await new Promise((r) => setTimeout(r, 1000))) {
      const now = await lookAt(job);
      if (now.state === "failed") throw new Error(now.message);
      if (now.state === "done") return await addPicture(assetId, kind, await fs.readFile(now.frames[0]));
    }
    throw new Error("Blender needed more than 12 minutes, so it was stopped");
  } finally {
    await stopRender(job);
  }
}

/** Fixes the look. For a character, the face from all matching pictures becomes the one every clip is compared with. */
export async function lock(assetId: string) {
  const { db, a, images } = await openAsset(assetId);
  if (a.type === "location") {
    if (!images.some((i) => i.kind === "Wide")) throw new Error("Add a wide picture first");
    return void (await db.update(schema.asset).set({ lockedAt: new Date() }).where(eq(schema.asset.id, assetId)));
  }
  const front = images.find((i) => i.kind === "Front" && i.face);
  if (!front?.face) throw new Error("Add a front picture first");
  const off = images.filter((i) => i.match !== null && i.match < SAME_PERSON && i.kind !== "Side");
  if (off.length) throw new Error(`${off.length === 1 ? "One picture looks" : `${off.length} pictures look`} like a different person. Replace the ones marked red.`);
  const same = images.filter((i) => i.face && (i.id === front.id || (i.match ?? 0) >= SAME_PERSON)).map((i) => i.face!);
  await db.update(schema.asset).set({ lockedAt: new Date(), face: average(same) }).where(eq(schema.asset.id, assetId));
}

export async function unlock(assetId: string) {
  await (await getDb()).update(schema.asset).set({ lockedAt: null }).where(eq(schema.asset.id, assetId));
}
