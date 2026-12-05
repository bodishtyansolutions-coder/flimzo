import { getViewer } from "@/lib/session";
import { KINDS, saveUpload, type UploadKind } from "@/lib/storage";

/** Streams one file into storage. Body = raw file bytes; ?kind=poster|backdrop|logo|thumbnail|trailer|video|subtitle&name=file.ext */
export async function PUT(req: Request) {
  const v = await getViewer();
  if (!v || v.role !== "admin") return Response.json({ error: "Admins only" }, { status: 403 });
  const u = new URL(req.url);
  const kind = u.searchParams.get("kind") as UploadKind | null;
  const name = u.searchParams.get("name") ?? "upload";
  if (!kind || !(kind in KINDS)) return Response.json({ error: "Unknown file kind" }, { status: 400 });
  const type = req.headers.get("content-type") ?? "";
  const rule = KINDS[kind];
  if (!rule.types.some((t) => type.startsWith(t)) && !(kind === "subtitle" && name.endsWith(".vtt")) && !(kind === "video" && name.endsWith(".m3u8")))
    return Response.json({ error: `That file type (${type || "unknown"}) can't be used here` }, { status: 415 });
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > rule.max * 1024 * 1024) return Response.json({ error: `Too big. The limit is ${rule.max} MB` }, { status: 413 });
  if (!req.body) return Response.json({ error: "Empty file" }, { status: 400 });
  // count the bytes as they arrive too, since the size header can be missing or wrong
  const cap = rule.max * 1024 * 1024;
  let seen = 0;
  const capped = req.body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, ctl) {
        seen += chunk.byteLength;
        if (seen > cap) ctl.error(new Error(`Too big. The limit is ${rule.max} MB`));
        else ctl.enqueue(chunk);
      },
    }),
  );
  try {
    const url = await saveUpload(kind, name, type, capped);
    return Response.json({ url });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}
