import type { Metadata } from "next";
import { asc } from "drizzle-orm";
import { SoundRoom } from "@/components/sounds";
import { connected } from "@/lib/connections";
import { getDb, schema } from "@/lib/db";
import { getLimits } from "@/lib/settings";
import { librarySounds } from "@/lib/sounds";
import { mediaUrl } from "@/lib/storage";
import { recentWork } from "@/lib/work";

export const metadata: Metadata = { title: "Sounds" };

export default async function SoundsPage() {
  const db = await getDb();
  const series = await db.select({ id: schema.series.id, title: schema.series.title }).from(schema.series).orderBy(asc(schema.series.createdAt));
  const assets = await db.select({ id: schema.asset.id, seriesId: schema.asset.seriesId, name: schema.asset.name, type: schema.asset.type, role: schema.asset.role, look: schema.asset.look }).from(schema.asset).orderBy(asc(schema.asset.name));
  return (
    <SoundRoom
      series={series}
      assets={assets}
      sounds={(await librarySounds()).map((s) => ({ id: s.id, use: s.use, assetId: s.assetId, name: s.name, prompt: s.prompt, length: s.length, url: mediaUrl(s.fileKey)! }))}
      work={(await recentWork()).filter((w) => w.kind === "sound")}
      connected={await connected()}
      paidOn={(await getLimits()).paidOn}
    />
  );
}
