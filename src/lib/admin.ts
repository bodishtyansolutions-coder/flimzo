"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, sql } from "drizzle-orm";
import { getDb, schema as s } from "./db";
import { requireAdmin, requireStaff } from "./session";
import { credit } from "./wallet";
import { agentReply } from "./support";
import { uid } from "./utils";
import { notifyNewEpisode, notifyRelease } from "./notify";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

/* Users */
export async function grantCoins(f: FormData) {
  await requireAdmin();
  const userId = str(f, "userId");
  const amount = Math.round(Number(f.get("amount")));
  if (!userId || !Number.isFinite(amount) || amount === 0 || Math.abs(amount) > 100000) return;
  await credit(userId, amount, "bonus", "admin", str(f, "note") || "Adjusted by the Flimza team");
  revalidatePath("/admin/users");
}

export async function setRole(f: FormData) {
  const me = await requireAdmin();
  const userId = str(f, "userId");
  const role = str(f, "role");
  if (!["viewer", "support", "admin"].includes(role) || userId === me.id) return;
  const db = await getDb();
  await db.update(s.user).set({ role }).where(eq(s.user.id, userId));
  revalidatePath("/admin/users");
}

export async function toggleBan(f: FormData) {
  const me = await requireAdmin();
  const userId = str(f, "userId");
  if (userId === me.id) return;
  const db = await getDb();
  const [u] = await db.select({ banned: s.user.banned }).from(s.user).where(eq(s.user.id, userId));
  if (!u) return;
  await db.update(s.user).set({ banned: !u.banned }).where(eq(s.user.id, userId));
  if (!u.banned) await db.delete(s.session).where(eq(s.session.userId, userId));
  revalidatePath("/admin/users");
}

/* Content */
export async function saveSeries(f: FormData) {
  await requireAdmin();
  const db = await getDb();
  const id = str(f, "id");
  const title = str(f, "title");
  if (!title) return;
  const slug = (str(f, "slug") || title).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
  const releaseAt = str(f, "releaseAt");
  const data = {
    title,
    slug,
    tagline: str(f, "tagline"),
    synopsis: str(f, "synopsis"),
    genres: str(f, "genres").split(",").map((g) => g.trim()).filter(Boolean),
    poster: str(f, "poster") || `https://picsum.photos/seed/flimza-${slug}/600/900`,
    backdrop: str(f, "backdrop") || `https://picsum.photos/seed/flimza-${slug}-b/1600/900`,
    accent: str(f, "accent") || "#0057ff",
    trailerUrl: str(f, "trailerUrl") || null,
    freeEpisodes: Math.max(0, Number(f.get("freeEpisodes") ?? 6) || 0),
    coinPrice: Math.max(0, Number(f.get("coinPrice") ?? 25) || 0),
    status: ["draft", "published", "coming_soon"].includes(str(f, "status")) ? str(f, "status") : "draft",
    featured: f.get("featured") === "on",
    maturity: str(f, "maturity") || "13+",
    language: str(f, "language") || "English",
    releaseAt: releaseAt ? new Date(releaseAt) : null,
    updatedAt: new Date(),
  };
  let target = id;
  if (id) {
    const [prev] = await db.select({ status: s.series.status }).from(s.series).where(eq(s.series.id, id));
    await db.update(s.series).set(data).where(eq(s.series.id, id));
    if (prev && prev.status !== "published" && data.status === "published") await notifyRelease(id);
  }
  else {
    target = uid();
    await db.insert(s.series).values({ id: target, ...data });
  }
  revalidatePath("/", "layout");
  redirect(`/admin/content/${target}?saved=1`);
}

export async function setSeriesStatus(f: FormData) {
  await requireAdmin();
  const db = await getDb();
  const status = str(f, "status");
  if (!["draft", "published", "coming_soon"].includes(status)) return;
  const id = str(f, "id");
  const [prev] = await db.select({ status: s.series.status }).from(s.series).where(eq(s.series.id, id));
  await db.update(s.series).set({ status, updatedAt: new Date() }).where(eq(s.series.id, id));
  if (prev && prev.status !== "published" && status === "published") await notifyRelease(id);
  revalidatePath("/", "layout");
}

export async function addEpisode(f: FormData) {
  await requireAdmin();
  const db = await getDb();
  const seriesId = str(f, "seriesId");
  const videoUrl = str(f, "videoUrl");
  if (!seriesId || !videoUrl) return;
  const [{ n }] = await db.select({ n: sql<number>`coalesce(max(${s.episode.number}), 0)::int` }).from(s.episode).where(eq(s.episode.seriesId, seriesId));
  const number = Number(f.get("number")) || Number(n) + 1;
  await db.insert(s.episode).values({
    id: uid(),
    seriesId,
    number,
    title: str(f, "title") || `Episode ${number}`,
    durationSec: Math.max(1, Number(f.get("durationSec")) || 90),
    videoUrl,
    thumbnail: str(f, "thumbnail") || null,
  });
  await notifyNewEpisode(seriesId, number);
  revalidatePath(`/admin/content/${seriesId}`);
}

export async function deleteEpisode(f: FormData) {
  await requireAdmin();
  const db = await getDb();
  await db.delete(s.episode).where(and(eq(s.episode.id, str(f, "id")), eq(s.episode.seriesId, str(f, "seriesId"))));
  revalidatePath(`/admin/content/${str(f, "seriesId")}`);
}

/* Support */
export async function replySupport(conversationId: string, body: string) {
  const me = await requireStaff();
  await agentReply(conversationId, { id: me.id, name: me.name }, body);
}

export async function setConversationStatus(conversationId: string, status: "open" | "resolved" | "bot") {
  const me = await requireStaff();
  const db = await getDb();
  await db.update(s.conversation).set({ status, agentUnread: false, assignedTo: status === "open" ? me.id : undefined }).where(eq(s.conversation.id, conversationId));
  if (status === "resolved")
    await db.insert(s.message).values({ conversationId, sender: "system", body: "This conversation was marked as solved. Write again any time if you need more help." });
}

/* Status page */
export async function setComponentStatus(f: FormData) {
  await requireStaff();
  const db = await getDb();
  await db.update(s.statusComponent).set({ status: str(f, "status") }).where(eq(s.statusComponent.id, str(f, "id")));
  revalidatePath("/status");
  revalidatePath("/admin/status");
}

export async function postIncident(f: FormData) {
  await requireStaff();
  const db = await getDb();
  const id = str(f, "id");
  const status = str(f, "status") || "investigating";
  const body = str(f, "body");
  if (!body) return;
  const update = { at: new Date().toISOString(), status, body };
  if (id) {
    const [inc] = await db.select().from(s.incident).where(eq(s.incident.id, id));
    if (!inc) return;
    await db
      .update(s.incident)
      .set({ status, updates: [update, ...inc.updates], resolvedAt: status === "resolved" ? new Date() : null })
      .where(eq(s.incident.id, id));
  } else {
    const title = str(f, "title");
    if (!title) return;
    await db.insert(s.incident).values({
      id: uid(),
      title,
      status,
      impact: str(f, "impact") || "minor",
      componentIds: f.getAll("componentIds").map(String),
      updates: [update],
      resolvedAt: status === "resolved" ? new Date() : null,
    });
  }
  revalidatePath("/status");
  revalidatePath("/admin/status");
}

/* Comment moderation */
export async function moderateComment(f: FormData) {
  await requireStaff();
  const id = Number(f.get("id"));
  const op = str(f, "op");
  if (!id) return;
  const db = await getDb();
  if (op === "hide") await db.update(s.comment).set({ hidden: true }).where(eq(s.comment.id, id));
  if (op === "restore") {
    await db.update(s.comment).set({ hidden: false, reports: 0 }).where(eq(s.comment.id, id));
    await db.delete(s.commentReport).where(eq(s.commentReport.commentId, id));
  }
  if (op === "delete") {
    await db.delete(s.comment).where(eq(s.comment.parentId, id));
    await db.delete(s.comment).where(eq(s.comment.id, id));
  }
  revalidatePath("/admin/comments");
}
