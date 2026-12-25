import { z } from "zod";
import { readJson } from "@/lib/rate-limit";
import { uploadTarget } from "@/lib/storage";
import { badInput, refuseStudio } from "@/lib/studio-import";

const Body = z.strictObject({
  files: z
    .array(
      z.discriminatedUnion("kind", [
        z.strictObject({ kind: z.literal("video"), name: z.string().min(1).max(200), type: z.enum(["video/mp4", "video/quicktime", "video/webm"]) }),
        z.strictObject({ kind: z.literal("thumbnail"), name: z.string().min(1).max(200), type: z.enum(["image/jpeg", "image/png", "image/webp"]) }),
      ]),
    )
    .min(1)
    .max(10),
});

/** Step 1 of sending an episode from the studio: links to upload the video and its picture straight to storage. */
export async function POST(req: Request) {
  const no = await refuseStudio(req);
  if (no) return no;
  const b = Body.safeParse(await readJson(req));
  if (!b.success) return badInput(b.error);
  try {
    return Response.json({ files: await Promise.all(b.data.files.map(async (f) => ({ kind: f.kind, ...(await uploadTarget(f.kind, f.name, f.type)) }))) });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 502 });
  }
}
