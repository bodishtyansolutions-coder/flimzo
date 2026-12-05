"use server";
import { money as fmtMoney, ownerAlert, tg } from "./telegram";
import { and, eq, inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { getDb, schema as s } from "./db";
import { getViewer } from "./session";
import { notify } from "./notify";
import { sendEmail } from "./email";
import { env } from "./env";
import { escapeHtml, tooMany } from "./rate-limit";
import { uid } from "./utils";
import { autoFlags, ensureProfile, getTaleSettings, handleIssue, isTrusted, slugFor } from "./tales";
import { AGREEMENT_VERSION, CONTRACT_VERSION, PUBLIC_STATUSES, REPORT_REASONS, THEMES, WARNINGS, money } from "./tales-meta";

type R<T = object> = ({ ok: true } & T) | { ok: false; error: string; needLogin?: boolean };
const NEED_LOGIN = { ok: false as const, error: "Log in first", needLogin: true };
const text = (v: unknown, max: number) => String(v ?? "").replace(/\r/g, "").trim().slice(0, max);

async function staff() {
  const v = await getViewer();
  if (!v || (v.role !== "admin" && v.role !== "support")) throw new Error("forbidden");
  return v;
}
async function admin() {
  const v = await getViewer();
  if (!v || v.role !== "admin") throw new Error("forbidden");
  return v;
}
function guard<A extends unknown[], T extends object>(fn: (...a: A) => Promise<R<T>>) {
  return async (...a: A): Promise<R<T>> => {
    try {
      return await fn(...a);
    } catch (e) {
      if (e instanceof Error && e.message === "forbidden") return { ok: false, error: "Not allowed." };
      console.error(e);
      return { ok: false, error: "Something went wrong. Please try again." };
    }
  };
}

/* ───────── Writing ───────── */

export type TaleInput = { id?: string; title: string; hook: string; body: string; themes: string[]; warnings: string[]; anonymous: boolean; penName: string };

/** Saves a draft (creates it the first time). */
export const saveTaleDraft = guard(async (input: TaleInput): Promise<R<{ id: string }>> => {
  const v = await getViewer();
  if (!v) return NEED_LOGIN;
  if (await tooMany("tale-draft", 120, 600, v.id)) return { ok: false, error: "Slow down a little." };
  const db = await getDb();
  const settings = await getTaleSettings();
  const data = {
    title: text(input.title, 120),
    hook: text(input.hook, 280),
    body: text(input.body, 30000),
    themes: (input.themes ?? []).filter((t) => (THEMES as readonly string[]).includes(t)).slice(0, 3),
    warnings: (input.warnings ?? []).filter((t) => (WARNINGS as readonly string[]).includes(t)),
    anonymous: !!input.anonymous,
    penName: text(input.penName, 40),
    updatedAt: new Date(),
  };
  if (input.id) {
    const [t] = await db.select().from(s.tale).where(eq(s.tale.id, input.id));
    if (!t || t.userId !== v.id) return { ok: false, error: "Story not found." };
    if (!["draft", "changes", "review", "rejected"].includes(t.status)) return { ok: false, error: "Published stories can't be edited. Delete it and share it again if something is wrong." };
    await db.update(s.tale).set(data).where(eq(s.tale.id, t.id));
    return { ok: true, id: t.id };
  }
  if (!settings.open) return { ok: false, error: "Story sharing is paused right now." };
  await ensureProfile(v.id);
  const id = uid("tale");
  await db.insert(s.tale).values({ id, userId: v.id, slug: slugFor(data.title || "story", id), ...data });
  return { ok: true, id };
});

/** Sends a draft for review (or publishes straight away for trusted writers, when that is switched on). */
export const submitTale = guard(async (input: TaleInput & { agree: boolean }): Promise<R<{ slug: string; status: string }>> => {
  const v = await getViewer();
  if (!v) return NEED_LOGIN;
  if (!input.agree) return { ok: false, error: "Please accept the Story Submission Agreement." };
  if (await tooMany("tale-submit", 6, 3600, v.id)) return { ok: false, error: "You've shared a lot today. Please try again later." };
  const title = text(input.title, 120);
  const hook = text(input.hook, 280);
  const body = text(input.body, 30000);
  if (title.length < 6) return { ok: false, error: "Give your story a title (at least 6 characters)." };
  if (hook.length < 20) return { ok: false, error: "Write a one-line hook of at least 20 characters." };
  const words = body.split(/\s+/).filter(Boolean).length;
  if (words < 150) return { ok: false, error: `Your story needs at least 150 words. It has ${words}.` };
  if (!input.themes?.length) return { ok: false, error: "Pick at least one theme." };
  const saved = await saveTaleDraft(input);
  if (!saved.ok) return saved;
  const db = await getDb();
  const [t] = await db.select().from(s.tale).where(eq(s.tale.id, saved.id));
  const settings = await getTaleSettings();
  const flags = autoFlags({ title, hook, body });
  const direct = settings.autoPublishTrusted && flags.length === 0 && (await isTrusted(v.id));
  const status = direct ? "published" : "review";
  await db
    .update(s.tale)
    .set({ status, flags, slug: t.status === "draft" ? slugFor(title, t.id) : t.slug, agreementVersion: AGREEMENT_VERSION, agreedAt: new Date(), reviewNote: "", publishedAt: direct ? new Date() : null, updatedAt: new Date() })
    .where(eq(s.tale.id, t.id));
  const [after] = await db.select({ slug: s.tale.slug }).from(s.tale).where(eq(s.tale.id, t.id));
  await ownerAlert(direct ? "📖 New story published" : "📝 New story waiting for review", [
    `“${tg(title)}”`,
    `<i>${tg(hook)}</i>`,
    `✍️ ${tg(input.anonymous ? "Anonymous" : input.penName || v.name)} · ${words} words`,
    `🏷 ${tg(input.themes.join(", "))}`,
    flags.length ? `⚠️ Auto-flags: ${tg(flags.join(", "))}` : "",
  ], `/admin/stories/${t.id}`);
  revalidatePath("/stories");
  return { ok: true, slug: after.slug, status };
});

export const deleteTale = guard(async (id: string): Promise<R> => {
  const v = await getViewer();
  if (!v) return NEED_LOGIN;
  const db = await getDb();
  const [t] = await db.select().from(s.tale).where(eq(s.tale.id, id));
  if (!t || (t.userId !== v.id && v.role !== "admin")) return { ok: false, error: "Story not found." };
  const [deal] = await db.select().from(s.taleDeal).where(and(eq(s.taleDeal.taleId, id), eq(s.taleDeal.status, "signed")));
  if (deal && v.role !== "admin") return { ok: false, error: "This story is under a signed adaptation deal, so it can't be deleted. Contact us if you need help." };
  await db.delete(s.tale).where(eq(s.tale.id, id));
  revalidatePath("/stories");
  return { ok: true };
});

/* ───────── Community ───────── */

async function publicTale(id: string) {
  const db = await getDb();
  const [t] = await db.select().from(s.tale).where(eq(s.tale.id, id));
  return t && PUBLIC_STATUSES.includes(t.status) ? t : null;
}

export const toggleTaleVote = guard(async (id: string): Promise<R<{ on: boolean; votes: number }>> => {
  const v = await getViewer();
  if (!v) return { ...NEED_LOGIN, error: "Log in to vote" };
  if (await tooMany("tale-vote", 60, 300, v.id)) return { ok: false, error: "Slow down a little." };
  const t = await publicTale(id);
  if (!t) return { ok: false, error: "Story not found." };
  if (t.userId === v.id) return { ok: false, error: "You can't vote for your own story." };
  const db = await getDb();
  const del = await db.delete(s.taleUpvote).where(and(eq(s.taleUpvote.taleId, id), eq(s.taleUpvote.userId, v.id))).returning();
  if (!del.length) await db.insert(s.taleUpvote).values({ taleId: id, userId: v.id }).onConflictDoNothing();
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(s.taleUpvote).where(eq(s.taleUpvote.taleId, id));
  return { ok: true, on: !del.length, votes: Number(n) };
});

export const toggleTaleSave = guard(async (id: string): Promise<R<{ on: boolean }>> => {
  const v = await getViewer();
  if (!v) return { ...NEED_LOGIN, error: "Log in to save stories" };
  if (await tooMany("tale-save", 60, 300, v.id)) return { ok: false, error: "Slow down a little." };
  if (!(await publicTale(id))) return { ok: false, error: "Story not found." };
  const db = await getDb();
  const del = await db.delete(s.taleSave).where(and(eq(s.taleSave.taleId, id), eq(s.taleSave.userId, v.id))).returning();
  if (!del.length) await db.insert(s.taleSave).values({ taleId: id, userId: v.id }).onConflictDoNothing();
  return { ok: true, on: !del.length };
});

export const postTaleComment = guard(async (id: string, body: string, parentId?: number): Promise<R<{ id: number }>> => {
  const v = await getViewer();
  if (!v) return { ...NEED_LOGIN, error: "Log in to comment" };
  const t = await publicTale(id);
  if (!t) return { ok: false, error: "Story not found." };
  const words = text(body, 1000);
  if (!words) return { ok: false, error: "Write something first." };
  if (await tooMany("tale-comment", 6, 60, v.id)) return { ok: false, error: "You're commenting fast. Wait a minute." };
  const db = await getDb();
  const [c] = await db.insert(s.taleComment).values({ taleId: id, userId: v.id, body: words, parentId: parentId ?? null }).returning({ id: s.taleComment.id });
  await ownerAlert("💬 New comment on a story", [`On “${tg(t.title)}”`, `👤 ${tg(v.name)}`, `<i>${tg(words.slice(0, 280))}</i>`], `/stories/${t.slug}#comments`);
  if (t.userId !== v.id) await notify([t.userId], { kind: "tale_comment", title: `${v.name} commented on your story`, body: words.slice(0, 120), href: `/stories/${t.slug}#comments` });
  revalidatePath(`/stories/${t.slug}`);
  return { ok: true, id: c.id };
});

export const deleteTaleComment = guard(async (commentId: number): Promise<R> => {
  const v = await getViewer();
  if (!v) return NEED_LOGIN;
  const db = await getDb();
  const [c] = await db.select().from(s.taleComment).where(eq(s.taleComment.id, commentId));
  if (!c) return { ok: true };
  const [t] = await db.select().from(s.tale).where(eq(s.tale.id, c.taleId));
  const mod = v.role === "admin" || v.role === "support";
  if (c.userId !== v.id && t?.userId !== v.id && !mod) return { ok: false, error: "You can only remove your own comments." };
  await db.delete(s.taleComment).where(eq(s.taleComment.parentId, commentId));
  await db.delete(s.taleComment).where(eq(s.taleComment.id, commentId));
  if (t) revalidatePath(`/stories/${t.slug}`);
  return { ok: true };
});

export const reportTale = guard(async (id: string, reason: string, note: string, commentId?: number): Promise<R> => {
  const v = await getViewer();
  if (!v) return { ...NEED_LOGIN, error: "Log in to report" };
  if (!REPORT_REASONS.some(([k]) => k === reason)) return { ok: false, error: "Pick a reason." };
  if (await tooMany("tale-report", 10, 3600, v.id)) return { ok: false, error: "Thanks, we have your reports." };
  const db = await getDb();
  const [t] = await db.select().from(s.tale).where(eq(s.tale.id, id));
  if (!t) return { ok: false, error: "Story not found." };
  const [dupe] = await db
    .select({ id: s.taleReport.id })
    .from(s.taleReport)
    .where(and(eq(s.taleReport.taleId, id), eq(s.taleReport.userId, v.id), commentId ? eq(s.taleReport.commentId, commentId) : sql`${s.taleReport.commentId} is null`));
  if (!dupe) await db.insert(s.taleReport).values({ taleId: id, commentId: commentId ?? null, userId: v.id, reason, note: text(note, 500) });
  // enough different people → hide it until a moderator looks
  const settings = await getTaleSettings();
  const [{ n }] = await db
    .select({ n: sql<number>`count(distinct ${s.taleReport.userId})::int` })
    .from(s.taleReport)
    .where(and(eq(s.taleReport.taleId, id), eq(s.taleReport.status, "open"), commentId ? eq(s.taleReport.commentId, commentId) : sql`${s.taleReport.commentId} is null`));
  await ownerAlert(commentId ? "🚩 A comment was reported" : "🚩 A story was reported", [
    `On “${tg(t.title)}”`,
    `Reason: <b>${tg(reason)}</b>`,
    note ? `<i>${tg(text(note, 280))}</i>` : "",
    `Reports so far: ${n}${Number(n) >= settings.reportThreshold ? " · auto-hidden until reviewed" : ""}`,
  ], `/admin/stories/${id}`);
  if (Number(n) >= settings.reportThreshold) {
    if (commentId) await db.update(s.taleComment).set({ hidden: true }).where(eq(s.taleComment.id, commentId));
    else if (PUBLIC_STATUSES.includes(t.status) && !["picked", "production", "released"].includes(t.status)) await db.update(s.tale).set({ status: "hidden", hiddenFrom: t.status }).where(eq(s.tale.id, id));
  }
  return { ok: true };
});

/** Records how far a reader got (once a day per reader per story). */
export async function recordTaleRead(id: string, depth: number) {
  if (typeof id !== "string" || id.length > 60) return;
  if (await tooMany("tale-read", 120, 600)) return;
  const v = await getViewer();
  const jar = await cookies();
  let g = jar.get("flz_guest")?.value;
  if (!v && !g) {
    g = crypto.randomUUID();
    jar.set("flz_guest", g, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 60 * 60 * 24 * 365, path: "/" });
  }
  const visitor = v ? `u:${v.id}` : `g:${g}`;
  const d = Math.max(0, Math.min(100, Math.round(Number(depth) || 0)));
  const db = await getDb();
  await db
    .insert(s.taleRead)
    .values({ taleId: id, visitor, day: new Date().toISOString().slice(0, 10), depth: d })
    .onConflictDoUpdate({ target: [s.taleRead.taleId, s.taleRead.visitor, s.taleRead.day], set: { depth: sql`greatest(${s.taleRead.depth}, ${d})` } });
}

/* ───────── Profile ───────── */

export const updateProfileInfo = guard(async (input: { handle: string; bio: string }): Promise<R<{ handle: string }>> => {
  const v = await getViewer();
  if (!v) return NEED_LOGIN;
  const p = await ensureProfile(v.id);
  const handle = text(input.handle, 20).toLowerCase().replace(/^@/, "");
  const issue = handleIssue(handle);
  if (issue) return { ok: false, error: issue };
  const db = await getDb();
  if (handle !== p.handle) {
    const [taken] = await db.select({ id: s.profile.userId }).from(s.profile).where(eq(s.profile.handle, handle));
    if (taken) return { ok: false, error: "That name is taken." };
  }
  await db.update(s.profile).set({ handle, bio: text(input.bio, 300), updatedAt: new Date() }).where(eq(s.profile.userId, v.id));
  revalidatePath(`/u/${handle}`);
  return { ok: true, handle };
});

export const updateStoryPayout = guard(async (input: { method: string; email: string }): Promise<R> => {
  const v = await getViewer();
  if (!v) return NEED_LOGIN;
  await ensureProfile(v.id);
  const email = text(input.email, 160);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "Enter a valid payout email." };
  const db = await getDb();
  await db.update(s.profile).set({ payoutMethod: input.method === "wise" ? "wise" : "paypal", payoutEmail: email, updatedAt: new Date() }).where(eq(s.profile.userId, v.id));
  return { ok: true };
});

/** The storyteller accepts or declines an adaptation offer. Signing = typing their full legal name. */
export const respondToDeal = guard(async (dealId: string, accept: boolean, signedName = ""): Promise<R> => {
  const v = await getViewer();
  if (!v) return NEED_LOGIN;
  const db = await getDb();
  const [d] = await db.select().from(s.taleDeal).where(eq(s.taleDeal.id, dealId));
  if (!d || d.userId !== v.id) return { ok: false, error: "Offer not found." };
  if (d.status !== "offered") return { ok: false, error: "This offer is no longer open." };
  if (+d.respondBy < Date.now()) {
    await db.update(s.taleDeal).set({ status: "expired" }).where(eq(s.taleDeal.id, d.id));
    return { ok: false, error: "This offer has expired." };
  }
  const [t] = await db.select().from(s.tale).where(eq(s.tale.id, d.taleId));
  const admins = (await db.select({ id: s.user.id }).from(s.user).where(eq(s.user.role, "admin"))).map((x) => x.id);
  if (!accept) {
    await db.update(s.taleDeal).set({ status: "declined" }).where(eq(s.taleDeal.id, d.id));
    if (t?.status === "picked") await db.update(s.tale).set({ status: "published" }).where(eq(s.tale.id, t.id));
    await ownerAlert("❌ A storyteller declined the deal", [`“${tg(t?.title ?? "")}”`], `/admin/stories/${d.taleId}`);
    await notify(admins, { kind: "tale_deal", title: "A storyteller declined an offer", body: t?.title ?? "", href: `/admin/stories/${d.taleId}` });
    return { ok: true };
  }
  const name = text(signedName, 120);
  if (name.split(/\s+/).length < 2) return { ok: false, error: "Type your full legal name to sign." };
  await db.update(s.taleDeal).set({ status: "signed", signedName: name, signedAt: new Date() }).where(eq(s.taleDeal.id, d.id));
  await db.update(s.tale).set({ status: "production" }).where(eq(s.tale.id, d.taleId));
  if (d.optionCents > 0) await db.insert(s.taleEarning).values({ dealId: d.id, userId: v.id, kind: "option", amountCents: d.optionCents });
  await ownerAlert("✍️ Story deal signed", [`“${tg(t?.title ?? "")}”`, `Signed by <b>${tg(name)}</b>`, `${d.sharePct}% revenue share${d.optionCents > 0 ? ` · option fee ${fmtMoney(d.optionCents)}` : ""}`], `/admin/stories/${d.taleId}`);
  await notify(admins, { kind: "tale_deal", title: `${name} signed the deal`, body: t?.title ?? "", href: `/admin/stories/${d.taleId}` });
  await sendEmail(v.email, "Your Flimza story deal is signed", `<p>Hi ${escapeHtml(v.name)},</p><p>Thank you for signing the Story Adaptation Agreement for <b>${escapeHtml(t?.title ?? "your story")}</b>. ${d.optionCents > 0 ? `Your option fee of ${money(d.optionCents)} is on its way, and you'll` : "You'll"} earn ${d.sharePct}% of the series' net revenue every month once it's out.</p><p>We'll keep you posted as the series is made. You can follow everything in your <a href="${env.appUrl}/u/me?tab=deals">profile</a>.</p><p>George<br>Flimza</p>`);
  revalidatePath("/u/me");
  return { ok: true };
});

/* ───────── Story Suite (admin) ───────── */

export const reviewTale = guard(async (id: string, decision: "approve" | "changes" | "reject", note = ""): Promise<R> => {
  const me = await staff();
  const db = await getDb();
  const [t] = await db.select().from(s.tale).where(eq(s.tale.id, id));
  if (!t) return { ok: false, error: "Story not found." };
  const msg = text(note, 1000);
  if (decision !== "approve" && !msg) return { ok: false, error: "Add a note so the storyteller knows why." };
  const status = decision === "approve" ? "published" : decision === "changes" ? "changes" : "rejected";
  await db.update(s.tale).set({ status, reviewNote: msg, reviewedBy: me.id, reviewedAt: new Date(), publishedAt: decision === "approve" ? t.publishedAt ?? new Date() : t.publishedAt }).where(eq(s.tale.id, id));
  const [u] = await db.select({ email: s.user.email, name: s.user.name }).from(s.user).where(eq(s.user.id, t.userId));
  const title = decision === "approve" ? "Your story is live" : decision === "changes" ? "Your story needs a small change" : "We couldn't publish your story";
  await notify([t.userId], { kind: "tale_review", title, body: decision === "approve" ? t.title : msg.slice(0, 140), href: decision === "approve" ? `/stories/${t.slug}` : `/stories/new?id=${t.id}` });
  if (u)
    await sendEmail(
      u.email,
      title,
      `<p>Hi ${escapeHtml(u.name)},</p>${decision === "approve" ? `<p><b>${escapeHtml(t.title)}</b> is now public. Share it so people can read and vote: <a href="${env.appUrl}/stories/${t.slug}">${env.appUrl}/stories/${t.slug}</a></p>` : `<p>About <b>${escapeHtml(t.title)}</b>:</p><p>${escapeHtml(msg)}</p>${decision === "changes" ? `<p>You can edit it and send it again from <a href="${env.appUrl}/stories/new?id=${t.id}">here</a>.</p>` : ""}`}<p>George<br>Flimza</p>`,
    );
  revalidatePath("/stories");
  revalidatePath("/admin/stories");
  return { ok: true };
});

export const setTaleVisibility = guard(async (id: string, action: "hide" | "restore" | "feature" | "unfeature"): Promise<R> => {
  await staff();
  const db = await getDb();
  const [t] = await db.select().from(s.tale).where(eq(s.tale.id, id));
  if (!t) return { ok: false, error: "Story not found." };
  if (action === "hide" && t.status !== "hidden") await db.update(s.tale).set({ status: "hidden", hiddenFrom: t.status }).where(eq(s.tale.id, id));
  if (action === "restore" && t.status === "hidden") await db.update(s.tale).set({ status: t.hiddenFrom ?? "published", hiddenFrom: null }).where(eq(s.tale.id, id));
  if (action === "feature" || action === "unfeature") await db.update(s.tale).set({ featured: action === "feature" }).where(eq(s.tale.id, id));
  revalidatePath("/stories");
  return { ok: true };
});

export const resolveTaleReports = guard(async (taleId: string, outcome: "upheld" | "dismissed", commentId?: number): Promise<R> => {
  await staff();
  const db = await getDb();
  await db
    .update(s.taleReport)
    .set({ status: outcome })
    .where(and(eq(s.taleReport.taleId, taleId), eq(s.taleReport.status, "open"), commentId ? eq(s.taleReport.commentId, commentId) : sql`${s.taleReport.commentId} is null`));
  if (commentId) await db.update(s.taleComment).set({ hidden: outcome === "upheld" }).where(eq(s.taleComment.id, commentId));
  else {
    const [t] = await db.select().from(s.tale).where(eq(s.tale.id, taleId));
    if (t && outcome === "upheld" && t.status !== "hidden") await db.update(s.tale).set({ status: "hidden", hiddenFrom: t.status }).where(eq(s.tale.id, taleId));
    if (t && outcome === "dismissed" && t.status === "hidden") await db.update(s.tale).set({ status: t.hiddenFrom ?? "published", hiddenFrom: null }).where(eq(s.tale.id, taleId));
  }
  revalidatePath("/stories");
  return { ok: true };
});

export const offerTaleDeal = guard(async (taleId: string, terms: { optionCents: number; sharePct: number; optionMonths: number; reversionMonths: number; note: string }): Promise<R> => {
  const me = await admin();
  const db = await getDb();
  const [t] = await db.select().from(s.tale).where(eq(s.tale.id, taleId));
  if (!t || !PUBLIC_STATUSES.includes(t.status)) return { ok: false, error: "Only public stories can get an offer." };
  const [open] = await db.select().from(s.taleDeal).where(and(eq(s.taleDeal.taleId, taleId), inArray(s.taleDeal.status, ["offered", "signed"])));
  if (open) return { ok: false, error: open.status === "signed" ? "This story already has a signed deal." : "An offer is already waiting for an answer." };
  const settings = await getTaleSettings();
  const optionCents = Math.max(0, Math.round(Number(terms.optionCents) || 0));
  const sharePct = Math.max(0, Math.min(50, Number(terms.sharePct) || 0));
  const optionMonths = Math.max(1, Math.min(60, Math.round(Number(terms.optionMonths) || 12)));
  const reversionMonths = Math.max(optionMonths, Math.min(120, Math.round(Number(terms.reversionMonths) || 18)));
  const id = uid("deal");
  await db.insert(s.taleDeal).values({ id, taleId, userId: t.userId, optionCents, sharePct, optionMonths, reversionMonths, note: text(terms.note, 1000), contractVersion: CONTRACT_VERSION, offeredBy: me.id, respondBy: new Date(Date.now() + settings.respondDays * 86400000) });
  await db.update(s.tale).set({ status: "picked" }).where(eq(s.tale.id, taleId));
  const [u] = await db.select({ email: s.user.email, name: s.user.name }).from(s.user).where(eq(s.user.id, t.userId));
  await notify([t.userId], { kind: "tale_deal", title: "Flimza wants to make your story a series", body: t.title, href: "/u/me?tab=deals" });
  if (u)
    await sendEmail(
      u.email,
      "Flimza wants to turn your story into a series",
      `<p>Hi ${escapeHtml(u.name)},</p><p>Our team loved <b>${escapeHtml(t.title)}</b> and we'd like to make it into a Flimza series.</p><p>The offer: ${money(optionCents)} when you sign, then ${sharePct}% of the series' net revenue every month for as long as it earns. You'll be credited on the series.</p><p>Read the full agreement and sign it in your <a href="${env.appUrl}/u/me?tab=deals">profile</a>. The offer is open for ${settings.respondDays} days.</p><p>George<br>Flimza</p>`,
    );
  // everyone who voted for it gets the good news too
  const voters = (await db.select({ id: s.taleUpvote.userId }).from(s.taleUpvote).where(eq(s.taleUpvote.taleId, taleId))).map((x) => x.id);
  await notify(voters, { kind: "tale_picked", title: "A story you voted for was picked for a series", body: t.title, href: `/stories/${t.slug}` });
  revalidatePath("/stories");
  return { ok: true };
});

export const withdrawTaleDeal = guard(async (dealId: string): Promise<R> => {
  await admin();
  const db = await getDb();
  const [d] = await db.select().from(s.taleDeal).where(eq(s.taleDeal.id, dealId));
  if (!d || d.status !== "offered") return { ok: false, error: "Only waiting offers can be withdrawn." };
  await db.update(s.taleDeal).set({ status: "withdrawn" }).where(eq(s.taleDeal.id, dealId));
  await db.update(s.tale).set({ status: "published" }).where(and(eq(s.tale.id, d.taleId), eq(s.tale.status, "picked")));
  return { ok: true };
});

/** Links the finished series; when it is public the story shows "Now a series" and the credit. */
export const linkTaleSeries = guard(async (taleId: string, seriesId: string | null): Promise<R> => {
  await admin();
  const db = await getDb();
  const [t] = await db.select().from(s.tale).where(eq(s.tale.id, taleId));
  if (!t) return { ok: false, error: "Story not found." };
  if (seriesId) {
    const [sr] = await db.select({ id: s.series.id, status: s.series.status }).from(s.series).where(eq(s.series.id, seriesId));
    if (!sr) return { ok: false, error: "Series not found." };
    await db.update(s.tale).set({ seriesId, status: sr.status === "published" ? "released" : "production" }).where(eq(s.tale.id, taleId));
    if (sr.status === "published") {
      const voters = (await db.select({ id: s.taleUpvote.userId }).from(s.taleUpvote).where(eq(s.taleUpvote.taleId, taleId))).map((x) => x.id);
      await notify([...voters, t.userId], { kind: "tale_released", title: `${t.title} is now a series`, body: "Episode 1 is free.", href: `/stories/${t.slug}` });
    }
  } else await db.update(s.tale).set({ seriesId: null, status: "production" }).where(eq(s.tale.id, taleId));
  revalidatePath(`/stories/${t.slug}`);
  return { ok: true };
});

/** Adds a month's revenue for a signed deal; the storyteller's share is worked out from the deal. */
export const addTaleRevenue = guard(async (dealId: string, period: string, revenueCents: number): Promise<R> => {
  await admin();
  if (!/^\d{4}-\d{2}$/.test(period)) return { ok: false, error: "Month must look like 2026-12." };
  const db = await getDb();
  const [d] = await db.select().from(s.taleDeal).where(eq(s.taleDeal.id, dealId));
  if (!d || d.status !== "signed") return { ok: false, error: "Only signed deals earn a share." };
  const [dupe] = await db.select({ id: s.taleEarning.id }).from(s.taleEarning).where(and(eq(s.taleEarning.dealId, dealId), eq(s.taleEarning.kind, "share"), eq(s.taleEarning.period, period)));
  if (dupe) return { ok: false, error: "That month is already recorded." };
  const rev = Math.max(0, Math.round(Number(revenueCents) || 0));
  const amount = Math.floor((rev * d.sharePct) / 100);
  await db.insert(s.taleEarning).values({ dealId, userId: d.userId, kind: "share", period, revenueCents: rev, amountCents: amount });
  await notify([d.userId], { kind: "tale_earning", title: `You earned ${money(amount)} from your series`, body: `Your share for ${period}.`, href: "/u/me?tab=earnings" });
  return { ok: true };
});

export const payTaleEarnings = guard(async (userId: string, reference: string): Promise<R> => {
  await admin();
  const db = await getDb();
  const rows = await db.update(s.taleEarning).set({ status: "paid", paidAt: new Date(), reference: text(reference, 120) || null }).where(and(eq(s.taleEarning.userId, userId), eq(s.taleEarning.status, "pending"))).returning();
  if (!rows.length) return { ok: false, error: "Nothing waiting to be paid." };
  const total = rows.reduce((a, r) => a + r.amountCents, 0);
  await notify([userId], { kind: "tale_earning", title: `We sent you ${money(total)}`, body: "Your story earnings were paid.", href: "/u/me?tab=earnings" });
  return { ok: true };
});

export const saveTaleSettings = guard(async (f: { open: boolean; autoPublishTrusted: boolean; reportThreshold: number; optionCents: number; sharePct: number; optionMonths: number; reversionMonths: number; respondDays: number }): Promise<R> => {
  await admin();
  const db = await getDb();
  await db
    .update(s.taleSettings)
    .set({
      open: !!f.open,
      autoPublishTrusted: !!f.autoPublishTrusted,
      reportThreshold: Math.max(1, Math.min(20, Math.round(f.reportThreshold))),
      optionCents: Math.max(0, Math.round(f.optionCents)),
      sharePct: Math.max(0, Math.min(50, Number(f.sharePct))),
      optionMonths: Math.max(1, Math.min(60, Math.round(f.optionMonths))),
      reversionMonths: Math.max(1, Math.min(120, Math.round(f.reversionMonths))),
      respondDays: Math.max(3, Math.min(90, Math.round(f.respondDays))),
      updatedAt: new Date(),
    })
    .where(eq(s.taleSettings.id, "default"));
  return { ok: true };
});
