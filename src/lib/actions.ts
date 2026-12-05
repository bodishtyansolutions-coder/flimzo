"use server";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb, schema as s } from "./db";
import { getViewer } from "./session";
import { credit, unlockEpisode } from "./wallet";
import { CHECKIN_LADDER, MISSIONS } from "./products";
import { today } from "./utils";

type R<T = object> = ({ ok: true } & T) | { ok: false; error: string; needLogin?: boolean };

async function me() {
  const v = await getViewer();
  return v;
}

export async function toggleList(seriesId: string): Promise<R<{ inList: boolean }>> {
  const v = await me();
  if (!v) return { ok: false, error: "Log in to save series", needLogin: true };
  const db = await getDb();
  const del = await db.delete(s.myList).where(and(eq(s.myList.userId, v.id), eq(s.myList.seriesId, seriesId))).returning();
  if (del.length) {
    revalidatePath("/library");
    return { ok: true, inList: false };
  }
  await db.insert(s.myList).values({ userId: v.id, seriesId });
  await db.insert(s.event).values({ userId: v.id, name: "list_added", props: { seriesId } });
  revalidatePath("/library");
  return { ok: true, inList: true };
}

export async function rateSeries(seriesId: string, value: -1 | 0 | 1 | 2): Promise<R> {
  const v = await me();
  if (!v) return { ok: false, error: "Log in to rate", needLogin: true };
  const db = await getDb();
  await db.delete(s.rating).where(and(eq(s.rating.userId, v.id), eq(s.rating.seriesId, seriesId)));
  if (value !== 0) {
    await db.insert(s.rating).values({ userId: v.id, seriesId, value });
    await db.insert(s.event).values({ userId: v.id, name: "rated", props: { seriesId, value } });
  }
  return { ok: true };
}

export async function toggleReminder(seriesId: string): Promise<R<{ on: boolean }>> {
  const v = await me();
  if (!v) return { ok: false, error: "Log in to get reminders", needLogin: true };
  const db = await getDb();
  const del = await db.delete(s.reminder).where(and(eq(s.reminder.userId, v.id), eq(s.reminder.seriesId, seriesId))).returning();
  if (del.length) return { ok: true, on: false };
  await db.insert(s.reminder).values({ userId: v.id, seriesId });
  return { ok: true, on: true };
}

export async function toggleLike(episodeId: string): Promise<R<{ liked: boolean }>> {
  const v = await me();
  if (!v) return { ok: false, error: "Log in to like episodes", needLogin: true };
  const db = await getDb();
  const del = await db.delete(s.like).where(and(eq(s.like.userId, v.id), eq(s.like.episodeId, episodeId))).returning();
  if (del.length) return { ok: true, liked: false };
  await db.insert(s.like).values({ userId: v.id, episodeId });
  return { ok: true, liked: true };
}

export async function unlock(episodeId: string): Promise<R<{ already: boolean }>> {
  const v = await me();
  if (!v) return { ok: false, error: "Log in to unlock", needLogin: true };
  const r = await unlockEpisode(v.id, episodeId);
  if (!r.ok) return { ok: false, error: r.error, ...(r.need ? { need: r.need } : {}) } as R<{ already: boolean }>;
  revalidatePath("/wallet");
  return { ok: true, already: r.already };
}

export async function saveProgress(episodeId: string, seriesId: string, positionSec: number, completed: boolean) {
  const v = await me();
  if (!v) return;
  const db = await getDb();
  const [prev] = await db.select().from(s.progress).where(and(eq(s.progress.userId, v.id), eq(s.progress.episodeId, episodeId)));
  await db
    .insert(s.progress)
    .values({ userId: v.id, episodeId, seriesId, positionSec: Math.round(positionSec), completed, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: [s.progress.userId, s.progress.episodeId],
      set: { positionSec: Math.round(positionSec), completed: completed || (prev?.completed ?? false), updatedAt: new Date() },
    });
  if (completed && !prev?.completed) await db.insert(s.event).values({ userId: v.id, name: "episode_completed", props: { episodeId, seriesId } });
}

export type CommentView = {
  id: number;
  parentId: number | null;
  body: string;
  createdAt: Date;
  name: string;
  avatar: string;
  likes: number;
  liked: boolean;
  mine: boolean;
  staff: boolean;
  replies: CommentView[];
};

export async function postComment(episodeId: string, body: string, parentId?: number): Promise<R<{ id: number }>> {
  const v = await me();
  if (!v) return { ok: false, error: "Log in to comment", needLogin: true };
  const text = body.trim().slice(0, 500);
  if (!text) return { ok: false, error: "Write something first" };
  const db = await getDb();
  // slow down floods: max 5 comments a minute
  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(s.comment)
    .where(and(eq(s.comment.userId, v.id), gte(s.comment.createdAt, new Date(Date.now() - 60_000))));
  if (Number(n) >= 5) return { ok: false, error: "You're commenting fast. Try again in a minute." };
  let parent: { id: number; userId: string; parentId: number | null } | undefined;
  if (parentId) {
    [parent] = await db.select({ id: s.comment.id, userId: s.comment.userId, parentId: s.comment.parentId }).from(s.comment).where(and(eq(s.comment.id, parentId), eq(s.comment.episodeId, episodeId)));
    if (!parent) return { ok: false, error: "That comment is gone" };
  }
  const root = parent ? (parent.parentId ?? parent.id) : null;
  const [row] = await db.insert(s.comment).values({ userId: v.id, episodeId, body: text, parentId: root }).returning({ id: s.comment.id });
  await db.insert(s.event).values({ userId: v.id, name: "commented", props: { episodeId, reply: !!parent } });
  if (parent && parent.userId !== v.id) {
    const [ep] = await db
      .select({ number: s.episode.number, slug: s.series.slug, title: s.series.title, poster: s.series.poster })
      .from(s.episode)
      .innerJoin(s.series, eq(s.series.id, s.episode.seriesId))
      .where(eq(s.episode.id, episodeId));
    if (ep)
      await db.insert(s.notification).values({
        userId: parent.userId,
        kind: "reply",
        title: `${v.name.split(" ")[0]} replied to your comment`,
        body: `"${text.slice(0, 90)}" on ${ep.title}, episode ${ep.number}`,
        href: `/watch/${ep.slug}/${ep.number}?comments=1`,
        image: ep.poster,
      });
  }
  return { ok: true, id: row.id };
}

export async function getComments(episodeId: string, sort: "top" | "new" = "top"): Promise<CommentView[]> {
  const v = await me();
  const db = await getDb();
  const rows = await db
    .select({
      id: s.comment.id,
      parentId: s.comment.parentId,
      body: s.comment.body,
      createdAt: s.comment.createdAt,
      userId: s.comment.userId,
      name: s.user.name,
      role: s.user.role,
      avatar: sql<string>`coalesce((select avatar from user_prefs p where p.user_id = ${s.comment.userId}), 'blue')`,
      likes: sql<number>`(select count(*)::int from comment_like l where l.comment_id = ${s.comment.id})`,
      liked: v ? sql<boolean>`exists(select 1 from comment_like l where l.comment_id = ${s.comment.id} and l.user_id = ${v.id})` : sql<boolean>`false`,
    })
    .from(s.comment)
    .innerJoin(s.user, eq(s.user.id, s.comment.userId))
    .where(and(eq(s.comment.episodeId, episodeId), eq(s.comment.hidden, false)))
    .orderBy(desc(s.comment.createdAt))
    .limit(300);
  const view = (r: (typeof rows)[number]): CommentView => ({
    id: r.id,
    parentId: r.parentId,
    body: r.body,
    createdAt: r.createdAt,
    name: r.name,
    avatar: r.avatar,
    likes: Number(r.likes),
    liked: !!r.liked,
    mine: r.userId === v?.id,
    staff: r.role === "admin" || r.role === "support",
    replies: [],
  });
  const top = rows.filter((r) => !r.parentId).map(view);
  const byId = new Map(top.map((c) => [c.id, c]));
  for (const r of [...rows].reverse()) if (r.parentId) byId.get(r.parentId)?.replies.push(view(r));
  if (sort === "top") top.sort((a, b) => b.likes + b.replies.length * 0.5 - (a.likes + a.replies.length * 0.5) || +b.createdAt - +a.createdAt);
  return top.slice(0, 100);
}

export async function toggleCommentLike(commentId: number): Promise<R<{ liked: boolean }>> {
  const v = await me();
  if (!v) return { ok: false, error: "Log in to like comments", needLogin: true };
  const db = await getDb();
  const del = await db.delete(s.commentLike).where(and(eq(s.commentLike.userId, v.id), eq(s.commentLike.commentId, commentId))).returning();
  if (del.length) return { ok: true, liked: false };
  await db.insert(s.commentLike).values({ userId: v.id, commentId }).onConflictDoNothing();
  return { ok: true, liked: true };
}

export async function deleteComment(commentId: number): Promise<R> {
  const v = await me();
  if (!v) return { ok: false, error: "Log in first", needLogin: true };
  const db = await getDb();
  const [c] = await db.select().from(s.comment).where(eq(s.comment.id, commentId));
  if (!c) return { ok: true };
  if (c.userId !== v.id && v.role !== "admin" && v.role !== "support") return { ok: false, error: "You can only delete your own comments" };
  await db.delete(s.comment).where(eq(s.comment.parentId, commentId));
  await db.delete(s.comment).where(eq(s.comment.id, commentId));
  return { ok: true };
}

export async function reportComment(commentId: number, reason = "other"): Promise<R> {
  const v = await me();
  if (!v) return { ok: false, error: "Log in to report", needLogin: true };
  const db = await getDb();
  const ins = await db.insert(s.commentReport).values({ userId: v.id, commentId, reason: reason.slice(0, 40) }).onConflictDoNothing().returning();
  if (ins.length) {
    const [c] = await db
      .update(s.comment)
      .set({ reports: sql`${s.comment.reports} + 1` })
      .where(eq(s.comment.id, commentId))
      .returning({ reports: s.comment.reports });
    // three separate reports hide it until the team reviews it
    if (c && c.reports >= 3) await db.update(s.comment).set({ hidden: true }).where(eq(s.comment.id, commentId));
  }
  return { ok: true };
}

/* ───────────── Notifications ───────────── */

export async function getNotifications() {
  const v = await me();
  if (!v) return { items: [], unread: 0 };
  const db = await getDb();
  const items = await db.select().from(s.notification).where(eq(s.notification.userId, v.id)).orderBy(desc(s.notification.createdAt)).limit(30);
  return { items, unread: items.filter((i) => !i.read).length };
}

export async function markNotificationsRead(id?: number): Promise<R> {
  const v = await me();
  if (!v) return { ok: false, error: "Log in first", needLogin: true };
  const db = await getDb();
  await db
    .update(s.notification)
    .set({ read: true })
    .where(id ? and(eq(s.notification.userId, v.id), eq(s.notification.id, id)) : eq(s.notification.userId, v.id));
  return { ok: true };
}

/* ───────────── Preferences ───────────── */

const PREF_KEYS = ["autoplayNext", "autoplayPreviews", "subtitles", "dataSaver", "emailNewEpisodes", "emailOffers"] as const;
const AVATARS = ["blue", "violet", "green", "amber", "rose", "cyan", "white"];

export async function savePref(key: (typeof PREF_KEYS)[number] | "avatar", value: boolean | string): Promise<R> {
  const v = await me();
  if (!v) return { ok: false, error: "Log in first", needLogin: true };
  if (key === "avatar" ? !AVATARS.includes(String(value)) : !PREF_KEYS.includes(key) || typeof value !== "boolean") return { ok: false, error: "Unknown setting" };
  const db = await getDb();
  await db.insert(s.prefs).values({ userId: v.id, [key]: value }).onConflictDoUpdate({ target: s.prefs.userId, set: { [key]: value } });
  revalidatePath("/", "layout");
  return { ok: true };
}

/* ───────────── Rewards ───────────── */

export async function checkIn(): Promise<R<{ coins: number; streak: number }>> {
  const v = await me();
  if (!v) return { ok: false, error: "Log in to check in", needLogin: true };
  const db = await getDb();
  const d = today();
  const [done] = await db.select().from(s.checkin).where(and(eq(s.checkin.userId, v.id), eq(s.checkin.day, d)));
  if (done) return { ok: false, error: "Already checked in today" };
  const y = today(new Date(Date.now() - 86400000));
  const [prev] = await db.select().from(s.checkin).where(and(eq(s.checkin.userId, v.id), eq(s.checkin.day, y)));
  const streak = prev ? (prev.streak % 7) + 1 : 1;
  const coins = CHECKIN_LADDER[streak - 1];
  await db.insert(s.checkin).values({ userId: v.id, day: d, streak, coins });
  await credit(v.id, coins, "bonus", "checkin", `Daily check-in, day ${streak}`);
  await db.insert(s.event).values({ userId: v.id, name: "checked_in", props: { streak } });
  revalidatePath("/rewards");
  return { ok: true, coins, streak };
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function missionProgress(_userId?: string) {
  // always the signed-in viewer's own progress, whatever id a caller sends
  const v = await me();
  if (!v) return [];
  const userId = v.id;
  const db = await getDb();
  const start = new Date(today() + "T00:00:00.000Z");
  const count = async (name: string) =>
    Number(
      (
        await db
          .select({ n: sql<number>`count(*)::int` })
          .from(s.event)
          .where(and(eq(s.event.userId, userId), eq(s.event.name, name), gte(s.event.createdAt, start)))
      )[0].n,
    );
  const metrics: Record<string, number> = {
    episodes_today: await count("episode_started"),
    completed_today: await count("episode_completed"),
    list_today: await count("list_added"),
    rated_today: await count("rated"),
    comment_today: await count("commented"),
  };
  const claims = await db.select().from(s.missionClaim).where(and(eq(s.missionClaim.userId, userId), eq(s.missionClaim.day, today())));
  const claimed = new Set(claims.map((c) => c.missionId));
  return MISSIONS.map((m) => ({ ...m, value: Math.min(m.goal, metrics[m.metric] ?? 0), claimed: claimed.has(m.id) }));
}

export async function claimMission(missionId: string): Promise<R<{ coins: number }>> {
  const v = await me();
  if (!v) return { ok: false, error: "Log in first", needLogin: true };
  const list = await missionProgress(v.id);
  const m = list.find((x) => x.id === missionId);
  if (!m) return { ok: false, error: "Unknown mission" };
  if (m.claimed) return { ok: false, error: "Already claimed" };
  if (m.value < m.goal) return { ok: false, error: "Not finished yet" };
  const db = await getDb();
  await db.insert(s.missionClaim).values({ userId: v.id, missionId, day: today() });
  await credit(v.id, m.coins, "bonus", "mission", m.title);
  revalidatePath("/rewards");
  return { ok: true, coins: m.coins };
}

export async function updateProfile(name: string): Promise<R> {
  const v = await me();
  if (!v) return { ok: false, error: "Log in first", needLogin: true };
  const n = name.trim().slice(0, 60);
  if (!n) return { ok: false, error: "Name can't be empty" };
  const db = await getDb();
  await db.update(s.user).set({ name: n, updatedAt: new Date() }).where(eq(s.user.id, v.id));
  revalidatePath("/account");
  return { ok: true };
}
