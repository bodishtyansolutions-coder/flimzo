import "server-only";
import fs from "node:fs/promises";
import path from "node:path";

/** Studio files are private: Supabase Storage online, a folder on this computer otherwise. */
const SB = process.env.SUPABASE_URL?.replace(/\/$/, "");
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const BUCKET = process.env.STUDIO_BUCKET ?? "studio";
export const online = Boolean(SB && KEY);
const ROOT = path.join(process.env.STUDIO_DATA_DIR ?? path.join(process.cwd(), ".data"), "media");
const auth = { authorization: `Bearer ${KEY}`, apikey: KEY ?? "" };

const TYPES: Record<string, string> = { ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".mp4": "video/mp4", ".mp3": "audio/mpeg", ".wav": "audio/wav", ".m4a": "audio/mp4" };
export const typeOf = (key: string) => TYPES[path.extname(key)] ?? "application/octet-stream";
const KEY_SHAPE = /^[a-z]+\/[a-z0-9_-]+\.[a-z0-9]+$/i;

function localPath(key: string) {
  if (!KEY_SHAPE.test(key)) throw new Error("Unknown file");
  return path.join(ROOT, key);
}

let bucket: Promise<void> | undefined;
function ensureBucket() {
  bucket ??= (async () => {
    const r = await fetch(`${SB}/storage/v1/bucket`, {
      method: "POST",
      headers: { ...auth, "content-type": "application/json" },
      body: JSON.stringify({ id: BUCKET, name: BUCKET, public: false }),
    });
    if (!r.ok && !/exists|duplicate/i.test(await r.text())) throw new Error(`File storage is not ready (${r.status})`);
  })().catch((e) => {
    bucket = undefined;
    throw e;
  });
  return bucket;
}

export async function save(key: string, body: Buffer) {
  if (!online) {
    if (process.env.VERCEL) throw new Error("File storage is missing. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.");
    const file = localPath(key);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, body);
    return key;
  }
  await ensureBucket();
  const r = await fetch(`${SB}/storage/v1/object/${BUCKET}/${key}`, {
    method: "POST",
    headers: { ...auth, "content-type": typeOf(key), "x-upsert": "true" },
    body: new Uint8Array(body),
  });
  if (!r.ok) throw new Error(`Saving the file failed (${r.status})`);
  return key;
}

export async function load(key: string): Promise<Buffer> {
  if (!online) return fs.readFile(localPath(key));
  const r = await fetch(`${SB}/storage/v1/object/${BUCKET}/${key}`, { headers: auth });
  if (!r.ok) throw new Error(`Reading the file failed (${r.status})`);
  return Buffer.from(await r.arrayBuffer());
}

/** Where a file is on this computer, for an editing program. Null online. */
export const pathOf = (key: string) => (online ? null : localPath(key));

/** Removes a file. A missing file is fine. */
export async function drop(key: string) {
  if (!online) return void (await fs.rm(localPath(key), { force: true }));
  await fetch(`${SB}/storage/v1/object/${BUCKET}/${key}`, { method: "DELETE", headers: auth });
}

/** A link that works for one hour, for a video service to fetch. Local files are sent inside the request instead. */
export async function linkFor(key: string): Promise<string> {
  if (!online) return `data:${typeOf(key)};base64,${(await load(key)).toString("base64")}`;
  const r = await fetch(`${SB}/storage/v1/object/sign/${BUCKET}/${key}`, {
    method: "POST",
    headers: { ...auth, "content-type": "application/json" },
    body: JSON.stringify({ expiresIn: 3600 }),
  });
  if (!r.ok) throw new Error(`Sharing the file failed (${r.status})`);
  return `${SB}/storage/v1${((await r.json()) as { signedURL: string }).signedURL}`;
}

export const mediaUrl = (key: string | null | undefined) => (key ? `/api/media/${key}` : null);
