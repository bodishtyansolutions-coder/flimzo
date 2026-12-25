import { signedIn } from "@/lib/auth";
import { addPicture, setVoice } from "@/lib/assets";
import { addUpload } from "@/lib/library";

export const maxDuration = 60;
const MAX = 15 * 1024 * 1024;

/** One picture or voice sample for a character or location, or a picture for the library. Body = the file. */
export async function PUT(req: Request) {
  if (!(await signedIn())) return Response.json({ error: "Please sign in again" }, { status: 401 });
  // browsers send this header themselves; it stops other websites from uploading in your name
  if (req.headers.get("sec-fetch-site") && req.headers.get("sec-fetch-site") !== "same-origin") return Response.json({ error: "Not allowed" }, { status: 403 });
  const q = new URL(req.url).searchParams;
  const body = Buffer.from(await req.arrayBuffer());
  if (!body.length) return Response.json({ error: "The file is empty" }, { status: 400 });
  if (body.length > MAX) return Response.json({ error: "The file is too big. The limit is 15 MB" }, { status: 413 });
  try {
    const id = q.get("asset") ?? "";
    if (q.has("library")) await addUpload(q.get("library") ?? "", body);
    else if (q.get("kind") === "voice") await setVoice(id, body);
    else await addPicture(id, q.get("kind") ?? "", body);
    return Response.json({ ok: true });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "The upload failed" }, { status: 400 });
  }
}
