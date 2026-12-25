import type { Metadata } from "next";
import { asc, eq } from "drizzle-orm";
import { Create, type Start } from "@/components/create";
import { PresetsProvider } from "@/components/look";
import { getDb, schema } from "@/lib/db";
import { getLibrary, getPresets } from "@/lib/library";
import { getShots } from "@/lib/live";
import { getLimits } from "@/lib/settings";
import { mediaUrl } from "@/lib/storage";

export const metadata: Metadata = { title: "Create" };

/** `from` opens an earlier shot with all its choices, `start` begins from a picture in the library. */
export default async function CreatePage({ searchParams }: { searchParams: Promise<{ from?: string; start?: string }> }) {
  const q = await searchParams;
  const db = await getDb();
  const series = await db.select({ id: schema.series.id, title: schema.series.title, direction: schema.series.direction }).from(schema.series).orderBy(asc(schema.series.createdAt));
  const assets = await db.select().from(schema.asset).orderBy(asc(schema.asset.createdAt));
  const images = await db.select().from(schema.assetImage).orderBy(asc(schema.assetImage.createdAt));
  const connected = (await db.select().from(schema.connection)).filter((c) => c.status === "ok").map((c) => c.provider);
  const [shot] = q.from ? await db.select().from(schema.shot).where(eq(schema.shot.id, q.from)) : [];
  const [picture] = q.start ? await db.select().from(schema.picture).where(eq(schema.picture.id, q.start)) : [];
  const first: Start | null = shot || picture ? {
    prompt: picture ? "" : shot?.prompt ?? "",
    seriesId: shot?.seriesId ?? null,
    model: shot?.model,
    seconds: shot?.seconds,
    ratio: shot?.ratio,
    direction: shot?.direction ?? {},
    pictures: [...(picture ? [{ fileKey: picture.fileKey, name: picture.name, use: "start" as const }] : []), ...(shot?.pictures ?? []).filter((p) => !picture || p.use !== "start")],
  } : null;
  return (
    <PresetsProvider value={await getPresets()}>
      <Create
        key={`${q.from ?? ""}/${q.start ?? ""}`}
        start={first}
        series={series}
        assets={assets.map((a) => {
          const mine = images.filter((i) => i.assetId === a.id);
          return { id: a.id, seriesId: a.seriesId, name: a.name, type: a.type, locked: Boolean(a.lockedAt), kinds: mine.map((i) => i.kind), picture: mediaUrl((mine.find((i) => i.kind === "Front" || i.kind === "Wide") ?? mine[0])?.fileKey) };
        })}
        connected={connected}
        limits={await getLimits()}
        library={await getLibrary()}
        first={await getShots({ kind: "free" })}
      />
    </PresetsProvider>
  );
}
