import "server-only";
import path from "node:path";
import fs from "node:fs";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

/**
 * Where Theater Suite uploads live.
 * - Local (default): .data/uploads, served by /media/... with range support for video.
 * - Supabase Storage: set SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY (+ SUPABASE_BUCKET, default "media").
 */
const SB_URL = process.env.SUPABASE_URL?.replace(/\/$/, "");
const SB_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const SB_BUCKET = process.env.SUPABASE_BUCKET ?? "media";
export const storageMode = SB_URL && SB_KEY ? "supabase" : "local";
export const LOCAL_ROOT = path.join(process.cwd(), ".data", "uploads");

export const KINDS = {
  poster: { types: ["image/"], max: 15 },
  backdrop: { types: ["image/"], max: 20 },
  logo: { types: ["image/"], max: 10 },
  thumbnail: { types: ["image/"], max: 10 },
  trailer: { types: ["video/"], max: 1024 },
  video: { types: ["video/", "application/vnd.apple.mpegurl", "application/x-mpegurl"], max: 4096 },
  subtitle: { types: ["text/vtt", "text/plain", "application/octet-stream"], max: 5 },
} as const;
export type UploadKind = keyof typeof KINDS;

export function safeName(name: string) {
  const ext = path.extname(name).toLowerCase().replace(/[^.a-z0-9]/g, "").slice(0, 8);
  const base = path.basename(name, path.extname(name)).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "file";
  return `${base}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}${ext}`;
}

export async function saveUpload(kind: UploadKind, name: string, type: string, body: ReadableStream<Uint8Array>): Promise<string> {
  const key = `${kind}/${new Date().toISOString().slice(0, 7)}/${safeName(name)}`;
  if (storageMode === "supabase") {
    const res = await fetch(`${SB_URL}/storage/v1/object/${SB_BUCKET}/${key}`, {
      method: "POST",
      headers: { authorization: `Bearer ${SB_KEY}`, "content-type": type || "application/octet-stream", "x-upsert": "false" },
      body,
      // @ts-expect-error Node fetch needs duplex for streamed bodies
      duplex: "half",
    });
    if (!res.ok) throw new Error(`Storage upload failed (${res.status})`);
    return publicUrl(key);
  }
  const file = path.join(LOCAL_ROOT, key);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await pipeline(Readable.fromWeb(body as never), fs.createWriteStream(file));
  return `/media/${key}`;
}

/** Files the studio uploads itself, straight to Supabase Storage: a one-time link that only accepts this file. */
export async function uploadTarget(kind: UploadKind, name: string, type: string) {
  if (storageMode !== "supabase") throw new Error("Supabase Storage isn't connected to the site");
  const key = `${kind}/${new Date().toISOString().slice(0, 7)}/${safeName(name)}`;
  const res = await fetch(`${SB_URL}/storage/v1/object/upload/sign/${SB_BUCKET}/${key}`, { method: "POST", headers: { authorization: `Bearer ${SB_KEY}`, "content-type": "application/json" }, body: "{}" });
  if (!res.ok) throw new Error(`Storage refused the upload link (${res.status})`);
  const { url } = (await res.json()) as { url: string };
  return { uploadUrl: `${SB_URL}/storage/v1${url}`, method: "PUT" as const, headers: { "content-type": type }, url: publicUrl(key) };
}
const publicUrl = (key: string) => `${SB_URL}/storage/v1/object/public/${SB_BUCKET}/${key}`;
/** True for a link to a file of this kind in our own storage. */
export const isStored = (url: string, kind: UploadKind) => storageMode === "supabase" && url.startsWith(publicUrl(`${kind}/`)) && !url.includes("..");

export function localFile(rel: string) {
  const file = path.normalize(path.join(LOCAL_ROOT, rel));
  if (!file.startsWith(LOCAL_ROOT + path.sep)) return null;
  return fs.existsSync(file) ? file : null;
}
