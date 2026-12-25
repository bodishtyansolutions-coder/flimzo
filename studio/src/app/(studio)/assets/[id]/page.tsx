import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { AssetEditor } from "@/components/asset-editor";
import { PlaceBuilder } from "@/components/place";
import { findBlender } from "@/lib/blender";
import { getDb, schema } from "@/lib/db";
import { SAME_PERSON } from "@/lib/faces";
import { mediaUrl } from "@/lib/storage";

export const metadata: Metadata = { title: "Look" };

export default async function AssetPage({ params }: { params: Promise<{ id: string }> }) {
  const db = await getDb();
  const [a] = await db.select().from(schema.asset).where(eq(schema.asset.id, (await params).id));
  if (!a) notFound();
  const images = await db.select().from(schema.assetImage).where(eq(schema.assetImage.assetId, a.id)).orderBy(asc(schema.assetImage.createdAt));
  const [meta] = await db.select().from(schema.connection).where(eq(schema.connection.provider, "meta"));
  const person = a.type === "character";
  return (
    <div className="max-w-6xl">
      <Link href={person ? "/characters" : "/locations"} className="text-soft hover:text-white">← {person ? "Characters" : "Locations"}</Link>
      <AssetEditor
        key={`${a.id}-${Boolean(a.lockedAt)}`}
        asset={{ id: a.id, type: a.type, name: a.name, role: a.role, look: a.look, lighting: a.lighting, voice: a.voice, voiceUrl: mediaUrl(a.voiceKey), locked: Boolean(a.lockedAt) }}
        images={images.map((i) => ({ id: i.id, kind: i.kind, url: mediaUrl(i.fileKey)!, face: Boolean(i.face), match: i.match, different: i.match !== null && i.match < SAME_PERSON && i.kind !== "Side" }))}
        canDraw={meta?.status === "ok"}
      />
      {!person && <PlaceBuilder id={a.id} name={a.name} look={a.look} saved={a.recipe} locked={Boolean(a.lockedAt)} installed={(await findBlender()) !== null} filled={images.map((i) => i.kind)} />}
    </div>
  );
}
