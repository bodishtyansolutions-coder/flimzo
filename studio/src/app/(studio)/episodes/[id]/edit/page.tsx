import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { CutRoom } from "@/components/cut";
import { EMPTY_CUT } from "@/lib/cut";
import { getDb, schema } from "@/lib/db";
import { getCut } from "@/lib/finish";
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
  return (
    <>
      <Link href={`/episodes/${id}`} className="text-soft hover:text-white">← Script</Link>
      <CutRoom
        key={id}
        episode={{ id, number: episode.number, title: episode.title }}
        start={row?.edit ?? EMPTY_CUT}
        job={{ state: row?.state ?? "idle", progress: row?.progress ?? 0, note: row?.note ?? "" }}
        finished={f ? { url: mediaUrl(f.fileKey)!, at: f.at, seconds: f.seconds, loudness: f.loudness, findings: f.findings } : null}
        library={(await getLibrary()).clips}
        local={!online}
      />
    </>
  );
}
