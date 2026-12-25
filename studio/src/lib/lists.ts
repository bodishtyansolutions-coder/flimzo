import "server-only";
import { asc, eq, inArray } from "drizzle-orm";
import type { AssetCard } from "@/components/asset-list";
import { getDb, schema } from "./db";
import { mediaUrl } from "./storage";

export async function assetGroups(type: "character" | "location") {
  const db = await getDb();
  const all = await db.select().from(schema.series).orderBy(asc(schema.series.createdAt));
  const items = await db.select().from(schema.asset).where(eq(schema.asset.type, type)).orderBy(asc(schema.asset.createdAt));
  const images = items.length ? await db.select().from(schema.assetImage).where(inArray(schema.assetImage.assetId, items.map((i) => i.id))).orderBy(asc(schema.assetImage.createdAt)) : [];
  return all.map((s) => ({
    id: s.id,
    title: s.title,
    items: items.filter((a) => a.seriesId === s.id).map((a): AssetCard => {
      const mine = images.filter((i) => i.assetId === a.id);
      const best = mine.find((i) => i.kind === "Front" || i.kind === "Wide") ?? mine[0];
      return { id: a.id, name: a.name, role: a.role || (type === "location" ? a.look : ""), locked: Boolean(a.lockedAt), picture: mediaUrl(best?.fileKey), pictures: mine.length };
    }),
  }));
}
