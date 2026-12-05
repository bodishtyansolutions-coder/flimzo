import { eq } from "drizzle-orm";
import { getViewer } from "@/lib/session";
import { getDb, schema as s } from "@/lib/db";

/** GDPR / CCPA data export: everything we hold about the signed-in viewer, as JSON. */
export async function GET() {
  const v = await getViewer();
  if (!v) return new Response("Log in first", { status: 401 });
  const db = await getDb();
  const by = <T extends { userId: unknown }>(t: T) => eq(t.userId as never, v.id);
  const [user] = await db.select({ id: s.user.id, name: s.user.name, email: s.user.email, createdAt: s.user.createdAt, role: s.user.role }).from(s.user).where(eq(s.user.id, v.id));
  const data = {
    exportedAt: new Date().toISOString(),
    user,
    preferences: await db.select().from(s.prefs).where(by(s.prefs)),
    wallet: await db.select().from(s.wallet).where(by(s.wallet)),
    coinHistory: await db.select().from(s.coinTx).where(by(s.coinTx)),
    purchases: await db.select().from(s.purchase).where(by(s.purchase)),
    unlocks: await db.select().from(s.unlock).where(by(s.unlock)),
    watchHistory: await db.select().from(s.progress).where(by(s.progress)),
    myList: await db.select().from(s.myList).where(by(s.myList)),
    ratings: await db.select().from(s.rating).where(by(s.rating)),
    likes: await db.select().from(s.like).where(by(s.like)),
    comments: await db.select().from(s.comment).where(by(s.comment)),
    reminders: await db.select().from(s.reminder).where(by(s.reminder)),
    notifications: await db.select().from(s.notification).where(by(s.notification)),
    events: await db.select().from(s.event).where(eq(s.event.userId, v.id)),
  };
  await db.insert(s.event).values({ userId: v.id, name: "data_exported", props: {} });
  return new Response(JSON.stringify(data, null, 2), {
    headers: { "content-type": "application/json", "content-disposition": `attachment; filename="flimzo-data-${new Date().toISOString().slice(0, 10)}.json"` },
  });
}
