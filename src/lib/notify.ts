import "server-only";
import { eq, inArray } from "drizzle-orm";
import { getDb, schema as s } from "./db";

type N = { kind: string; title: string; body?: string; href?: string; image?: string | null };

export async function notify(userIds: string[], n: N) {
  const ids = [...new Set(userIds)].filter(Boolean);
  if (!ids.length) return;
  const db = await getDb();
  await db.insert(s.notification).values(ids.map((userId) => ({ userId, kind: n.kind, title: n.title, body: n.body ?? "", href: n.href ?? null, image: n.image ?? null })));
}

/** Everyone who saved the series or asked to be reminded about it. */
export async function seriesAudience(seriesId: string) {
  const db = await getDb();
  const a = await db.select({ id: s.myList.userId }).from(s.myList).where(eq(s.myList.seriesId, seriesId));
  const b = await db.select({ id: s.reminder.userId }).from(s.reminder).where(eq(s.reminder.seriesId, seriesId));
  return [...new Set([...a, ...b].map((x) => x.id))];
}

export async function notifyNewEpisode(seriesId: string, number: number) {
  const db = await getDb();
  const [x] = await db.select().from(s.series).where(eq(s.series.id, seriesId));
  if (!x || x.status !== "published") return;
  await notify(await seriesAudience(seriesId), {
    kind: "new_episode",
    title: `New episode of ${x.title}`,
    body: `Episode ${number} is out now.`,
    href: `/watch/${x.slug}/${number}`,
    image: x.poster,
  });
}

export async function notifyRelease(seriesId: string) {
  const db = await getDb();
  const [x] = await db.select().from(s.series).where(eq(s.series.id, seriesId));
  if (!x) return;
  await notify(await seriesAudience(seriesId), {
    kind: "release",
    title: `${x.title} is here`,
    body: "The series you were waiting for just premiered. Episode 1 is free.",
    href: `/series/${x.slug}`,
    image: x.poster,
  });
}

export async function userNames(ids: string[]) {
  if (!ids.length) return new Map<string, string>();
  const db = await getDb();
  const rows = await db.select({ id: s.user.id, name: s.user.name }).from(s.user).where(inArray(s.user.id, ids));
  return new Map(rows.map((r) => [r.id, r.name]));
}
