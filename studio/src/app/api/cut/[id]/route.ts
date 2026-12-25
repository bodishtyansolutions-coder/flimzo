import { pathToFileURL } from "node:url";
import { eq } from "drizzle-orm";
import { signedIn } from "@/lib/auth";
import { toSrt, toXml } from "@/lib/cut";
import { getDb, schema } from "@/lib/db";
import { getCut } from "@/lib/finish";
import { subtitleFiles } from "@/lib/translate";
import { pathOf } from "@/lib/storage";

/** Downloads of an edit: ?as=srt for subtitles, ?as=vtt&lang=es for one language, ?as=xml for DaVinci Resolve and Premiere Pro. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await signedIn())) return new Response("Sign in", { status: 401 });
  const { id } = await params;
  const row = await getCut(id);
  const [episode] = await (await getDb()).select().from(schema.episode).where(eq(schema.episode.id, id));
  if (!row || !episode) return new Response("Not found", { status: 404 });
  const name = `episode-${episode.number}`;
  const send = (body: string, type: string, ext: string) => new Response(body, { headers: { "content-type": `${type}; charset=utf-8`, "content-disposition": `attachment; filename="${name}.${ext}"`, "cache-control": "no-store" } });
  const q = new URL(req.url).searchParams;
  if (q.get("as") === "vtt") {
    const file = (await subtitleFiles(id)).find((f) => f.lang === q.get("lang"));
    return file ? send(file.vtt, "text/vtt", `${file.lang}.vtt`) : new Response("This language is not ready", { status: 404 });
  }
  if (q.get("as") === "xml") {
    // the program opens the clips from this computer, so this only works where the files are
    if (!pathOf("clips/x.mp4")) return new Response("Only available when the studio runs on your computer", { status: 400 });
    return send(toXml(row.edit, `${episode.number}. ${episode.title}`, (key) => pathToFileURL(pathOf(key)!).href.replace("file:///", "file://localhost/")), "application/xml", "xml");
  }
  return send(toSrt(row.edit), "application/x-subrip", "srt");
}
