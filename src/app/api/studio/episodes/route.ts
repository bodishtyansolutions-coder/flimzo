import { and, eq, or } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb, schema as s } from "@/lib/db";
import { env } from "@/lib/env";
import { languageName, normalizeLang } from "@/lib/languages";
import { readJson } from "@/lib/rate-limit";
import { isStored, saveUpload } from "@/lib/storage";
import { badInput, refuseStudio } from "@/lib/studio-import";
import { uid } from "@/lib/utils";
import { parseVtt } from "@/lib/vtt";

const Body = z.strictObject({
  series: z.string().min(1).max(100), // slug or id
  episode: z.number().int().min(1).max(10_000),
  title: z.string().trim().max(200).default(""),
  description: z.string().trim().max(3000).default(""),
  seconds: z.number().positive().max(36_000),
  video: z.string().refine((u) => isStored(u, "video"), "upload the video through /api/studio/uploads first"),
  thumbnail: z.string().refine((u) => isStored(u, "thumbnail"), "upload the picture through /api/studio/uploads first").optional(),
  subtitles: z
    .array(
      z.strictObject({
        lang: z.string().max(20).transform((l, ctx) => normalizeLang(l) ?? (ctx.addIssue({ code: "custom", message: `"${l}" isn't a language tag` }), z.NEVER)),
        vtt: z.string().max(300_000).refine((t) => t.replace(/^\uFEFF/, "").startsWith("WEBVTT") && parseVtt(t).length > 0, "not a WebVTT file with lines in it"),
      }),
    )
    .max(40)
    .refine((l) => new Set(l.map((x) => x.lang)).size === l.length, "each language can be sent once")
    .default([]),
});

/** Step 2: saves the episode as a draft with all its subtitles. Sending it again replaces the draft; a published episode is never touched. */
export async function POST(req: Request) {
  const no = await refuseStudio(req);
  if (no) return no;
  const b = Body.safeParse(await readJson(req, 4_000_000));
  if (!b.success) return badInput(b.error);
  const d = b.data;
  const db = await getDb();
  const [series] = await db.select({ id: s.series.id }).from(s.series).where(or(eq(s.series.slug, d.series), eq(s.series.id, d.series)));
  if (!series) return Response.json({ error: `There is no series "${d.series}" on the site. Create it in Theater Suite first.` }, { status: 404 });
  const here = and(eq(s.episode.seriesId, series.id), eq(s.episode.number, d.episode));
  const [old] = await db.select({ status: s.episode.status, thumbnail: s.episode.thumbnail }).from(s.episode).where(here);
  const live = () => Response.json({ error: `Episode ${d.episode} is already published. Unpublish it in Theater Suite to replace it.` }, { status: 409 });
  if (old && old.status !== "draft") return live();

  let subtitles;
  try {
    subtitles = await Promise.all(d.subtitles.map(async (t) => ({ lang: t.lang, url: await saveUpload("subtitle", `${t.lang}.vtt`, "text/vtt", new Blob([t.vtt]).stream()) })));
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 502 });
  }
  const values = {
    title: d.title || `Episode ${d.episode}`,
    synopsis: d.description,
    durationSec: Math.max(1, Math.round(d.seconds)),
    videoUrl: d.video,
    thumbnail: d.thumbnail ?? old?.thumbnail ?? null,
    subtitles,
  };
  let id: string;
  if (old) {
    // checked again in the same statement, in case it was published while the files were saving
    const [row] = await db.update(s.episode).set(values).where(and(here, eq(s.episode.status, "draft"))).returning({ id: s.episode.id });
    if (!row) return live();
    id = row.id;
  } else {
    id = uid("ep");
    await db.insert(s.episode).values({ id, seriesId: series.id, number: d.episode, status: "draft", notified: false, ...values });
  }
  await db.insert(s.contentLog).values({
    seriesId: series.id,
    userName: "Studio",
    action: "episodes",
    detail: `${old ? "Replaced" : "Added"} draft episode ${d.episode}, subtitles: ${subtitles.map((t) => languageName(t.lang, true)).join(", ") || "none"}`.slice(0, 300),
  });
  revalidatePath(`/admin/studio/${series.id}`);
  return Response.json({ ok: true, id, replaced: !!old, review: `${env.appUrl}/admin/studio/${series.id}?tab=episodes` });
}
