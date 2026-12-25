import type { Metadata } from "next";
import { asc, isNotNull } from "drizzle-orm";
import { ModelTest } from "@/components/model-test";
import { getDb, schema } from "@/lib/db";
import { getLimits } from "@/lib/settings";
import { getShots } from "@/lib/live";

export const metadata: Metadata = { title: "Model test" };

export default async function TestPage() {
  const db = await getDb();
  const locked = await db.select({ id: schema.asset.id, name: schema.asset.name, type: schema.asset.type }).from(schema.asset).where(isNotNull(schema.asset.lockedAt)).orderBy(asc(schema.asset.name));
  const images = await db.select({ assetId: schema.assetImage.assetId, kind: schema.assetImage.kind }).from(schema.assetImage);
  const on = (await db.select().from(schema.connection)).filter((c) => c.status === "ok").map((c) => c.provider);
  return <ModelTest assets={locked.map((a) => ({ ...a, kinds: images.filter((i) => i.assetId === a.id).map((i) => i.kind) }))} connected={on} limits={await getLimits()} first={await getShots({ kind: "test" })} />;
}
