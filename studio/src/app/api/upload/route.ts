import { signedIn } from "@/lib/auth";
import { addPicture, setVoice } from "@/lib/assets";
import { addSound } from "@/lib/finish";
import { addUpload } from "@/lib/library";
import { keepUpload } from "@/lib/sounds";

export const maxDuration = 60;
const MAX = 15 * 1024 * 1024;
const MAX_SOUND = 60 * 1024 * 1024;

/** A picture or voice sample for a character or location, a picture for the library, or a sound for an episode. Body = the file. */
export async function PUT(req: Request) {
  if (!(await signedIn())) return Response.json({ error: "Please sign in again" }, { status: 401 });
  // browsers send this header themselves; it stops other websites from uploading in your name
  if (req.headers.get("sec-fetch-site") && req.headers.get("sec-fetch-site") !== "same-origin") return Response.json({ error: "Not allowed" }, { status: 403 });
  const q = new URL(req.url).searchParams;
  const body = Buffer.from(await req.arrayBuffer());
  if (!body.length) return Response.json({ error: "The file is empty" }, { status: 400 });
  const max = q.has("sound") ? MAX_SOUND : MAX;
  if (body.length > max) return Response.json({ error: `The file is too big. The limit is ${max / 1024 / 1024} MB` }, { status: 413 });
  try {
    const id = q.get("asset") ?? "";
    if (q.has("sound")) {
      const sound = await addSound(q.get("sound") ?? "", body);
      const use = (["theme", "place", "effect", "music"] as const).find((u) => u === q.get("use"));
      if (use) await keepUpload(use, q.get("series"), q.get("asset"), sound); // for every episode, not only this one
      return Response.json({ ok: true, sound });
    }
    if (q.has("library")) await addUpload(q.get("library") ?? "", body);
    else if (q.get("kind") === "voice") await setVoice(id, body);
    else await addPicture(id, q.get("kind") ?? "", body);
    return Response.json({ ok: true });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "The upload failed" }, { status: 400 });
  }
}
