import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { eq, inArray } from "drizzle-orm";
import { CutRoom } from "@/components/cut";
import { EMPTY_CUT } from "@/lib/cut";
import { getDb, schema } from "@/lib/db";
import { getCut } from "@/lib/finish";
import { connected } from "@/lib/connections";
import { sharpPrice } from "@/lib/prices";
import { soundOf } from "@/lib/sounds";
import { languagesOf } from "@/lib/translate";
import { recentWork } from "@/lib/work";
import { getLibrary } from "@/lib/library";
import { mediaUrl, online } from "@/lib/storage";

export const metadata: Metadata = { title: "Edit" };
export const maxDuration = 800; // a finished episode is made after the page has answered

export default async function EditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [episode] = await (await getDb()).select().from(schema.episode).where(eq(schema.episode.id, id));
  if (!episode) notFound();
  const row = await getCut(id);
  const f = row?.finished;
  const edit = { ...EMPTY_CUT, ...row?.edit };
  const takes = edit.clips.length ? await (await getDb()).select({ id: schema.take.id, model: schema.take.model, sharpKey: schema.take.sharpKey }).from(schema.take).where(inArray(schema.take.id, edit.clips.map((c) => c.takeId))) : [];
  const work = (await recentWork()).filter((w) => w.kind !== "voice" && w.state !== "done");
  const dull = takes.filter((t) => !t.sharpKey && t.model !== "practice" && t.model !== "blender").map((t) => edit.clips.find((c) => c.takeId === t.id)!);
  const [season] = await (await getDb()).select().from(schema.season).where(eq(schema.season.id, episode.seasonId));
  const sound = await soundOf(id, edit);
  return (
    <>
      <Link href={`/episodes/${id}`} className="text-soft hover:text-white">← Script</Link>
      <CutRoom
        key={id}
        episode={{ id, number: episode.number, title: episode.title }}
        start={edit}
        job={{ state: row?.state ?? "idle", progress: row?.progress ?? 0, note: row?.note ?? "" }}
        finished={f ? { url: mediaUrl(f.fileKey)!, at: f.at, seconds: f.seconds, loudness: f.loudness, findings: f.findings } : null}
        library={(await getLibrary()).clips}
        local={!online}
        extras={{
          connected: await connected(),
          sound: { ready: sound.ready, total: sound.total, making: sound.making, missing: sound.open.map((n) => n.name), usd: sound.usd },
          sharp: { open: dull.map((c) => ({ takeId: c.takeId, name: c.name })), usd: dull.reduce((n, c) => n + sharpPrice(c.length), 0), done: takes.length - dull.length },
          languages: await languagesOf(id),
          site: { seasonId: season.id, series: season.site ?? "", sent: row?.sent ? { ...row.sent, current: row.sent.fileKey === f?.fileKey } : null },
          work,
        }}
      />
    </>
  );
}
