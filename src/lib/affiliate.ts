import "server-only";
import { and, desc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { getDb, schema as s } from "./db";
import { uid } from "./utils";

export const AFF_COOKIE = "flz_aff";

export type AffiliateSettings = typeof s.affiliateSettings.$inferSelect;
export type Affiliate = typeof s.affiliate.$inferSelect;

const DEFAULT_SETTINGS: AffiliateSettings = { id: "default", open: true, rate: 50, cookieDays: 60, holdDays: 30, minPayoutCents: 5000, trialDays: 30, updatedAt: new Date(0) };

export async function getAffiliateSettings(): Promise<AffiliateSettings> {
  const db = await getDb();
  const [row] = await db.select().from(s.affiliateSettings).where(eq(s.affiliateSettings.id, "default"));
  return row ?? DEFAULT_SETTINGS;
}

/** Top-level names a partner page can never take, so flimza.com/<handle> never hides a real page. */
const RESERVED = new Set(
  `about accessibility account admin affiliate affiliates api app apps auth billing blog careers checkout contact cookies copyright
   discover download faq for-you guidelines help home invite join legal library login logout media new partner partners pass press
   pricing privacy refunds rewards robots search series settings signup sign-in sign-up sitemap status store studio support team terms
   watch wallet www flimza flimzo official staff moderator null undefined root reset-password forgot-password icon favicon samples _next`.split(/\s+/),
);

export function normalizeHandle(raw: string) {
  return raw
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "")
    .slice(0, 24);
}

export function handleProblem(handle: string): string | null {
  if (handle.length < 3) return "Use at least 3 letters or numbers.";
  if (handle.length > 24) return "Keep it under 24 characters.";
  if (!/^[a-z0-9]+$/.test(handle)) return "Only letters and numbers.";
  if (RESERVED.has(handle)) return "That name is reserved.";
  return null;
}

export async function handleAvailable(handle: string, exceptId?: string) {
  const problem = handleProblem(handle);
  if (problem) return { ok: false as const, error: problem };
  const db = await getDb();
  const [row] = await db.select({ id: s.affiliate.id }).from(s.affiliate).where(eq(s.affiliate.handle, handle));
  if (row && row.id !== exceptId) return { ok: false as const, error: "Someone already has that one." };
  return { ok: true as const };
}

/** Suggest a short, easy to remember handle from a name: "Maya Reyes" → "maya", then "mayar", "mayareyes", "maya2"… */
export async function suggestHandle(name: string) {
  const parts = name.toLowerCase().split(/\s+/).map(normalizeHandle).filter(Boolean);
  const first = parts[0] ?? "partner";
  const tries = [first, first + (parts[1]?.[0] ?? ""), parts.join(""), ...Array.from({ length: 20 }, (_, i) => `${first}${i + 2}`)];
  for (const t of tries) if ((await handleAvailable(t)).ok) return t;
  return `${first}${Math.floor(Math.random() * 9000 + 1000)}`;
}

export async function getAffiliateByHandle(handle: string) {
  const db = await getDb();
  const [a] = await db.select().from(s.affiliate).where(eq(s.affiliate.handle, normalizeHandle(handle)));
  return a ?? null;
}

export async function getAffiliateForUser(userId: string) {
  const db = await getDb();
  const [a] = await db.select().from(s.affiliate).where(eq(s.affiliate.userId, userId));
  return a ?? null;
}

/** Daily visitor fingerprint for de-duplicating clicks. The raw address is never stored. */
export async function visitorHash(ip: string, ua: string) {
  const data = new TextEncoder().encode(`${new Date().toISOString().slice(0, 10)}|${ip}|${ua}`);
  const d = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(d).slice(0, 10), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function recordClick(a: Affiliate, path: string, referrer: string, visitor: string) {
  const db = await getDb();
  const since = new Date(Date.now() - 86400000);
  const [dup] = await db
    .select({ id: s.affiliateClick.id })
    .from(s.affiliateClick)
    .where(and(eq(s.affiliateClick.affiliateId, a.id), eq(s.affiliateClick.visitor, visitor), gte(s.affiliateClick.createdAt, since)))
    .limit(1);
  if (dup) return false;
  let host = "";
  try {
    host = referrer ? new URL(referrer).host : "";
  } catch {}
  await db.insert(s.affiliateClick).values({ affiliateId: a.id, path: path.slice(0, 200), referrer: host.slice(0, 120), visitor });
  return true;
}

/** Called once when an account is created. Ties the viewer to the partner whose link they came from, for life. */
export async function attributeSignup(userId: string, cookieHeader: string | null | undefined) {
  const m = cookieHeader?.match(new RegExp(`(?:^|;\\s*)${AFF_COOKIE}=([^;]+)`));
  if (!m) return;
  const affiliateId = decodeURIComponent(m[1]);
  const db = await getDb();
  const [a] = await db.select().from(s.affiliate).where(eq(s.affiliate.id, affiliateId));
  if (!a || a.status !== "approved" || a.userId === userId) return;
  await db.insert(s.affiliateReferral).values({ userId, affiliateId: a.id }).onConflictDoNothing();
  await db.insert(s.event).values({ userId, name: "affiliate_signup", props: { affiliateId: a.id, handle: a.handle } });
}

export async function referralFor(userId: string) {
  const db = await getDb();
  const [r] = await db
    .select({ affiliateId: s.affiliateReferral.affiliateId, trialStartedAt: s.affiliateReferral.trialStartedAt, displayName: s.affiliate.displayName, handle: s.affiliate.handle, status: s.affiliate.status })
    .from(s.affiliateReferral)
    .innerJoin(s.affiliate, eq(s.affiliate.id, s.affiliateReferral.affiliateId))
    .where(eq(s.affiliateReferral.userId, userId));
  return r ?? null;
}

/** Viewers who came from a partner get their first month of Flimza Pass free (card on file, then it renews). */
export async function freeMonthOffer(userId: string) {
  const r = await referralFor(userId);
  if (!r || r.trialStartedAt) return null;
  const db = await getDb();
  const [paidPass] = await db
    .select({ id: s.purchase.id })
    .from(s.purchase)
    .where(and(eq(s.purchase.userId, userId), sql`${s.purchase.productId} like 'pass_%'`))
    .limit(1);
  if (paidPass) return null;
  const settings = await getAffiliateSettings();
  return { days: settings.trialDays, partner: r.displayName, handle: r.handle };
}

export async function markTrialStarted(userId: string) {
  const db = await getDb();
  await db.update(s.affiliateReferral).set({ trialStartedAt: new Date() }).where(eq(s.affiliateReferral.userId, userId));
}

/** Creates the partner's share of a payment. Idempotent on the purchase. Free trial payments ($0) earn nothing. */
export async function recordCommission(p: { id: string; userId: string; productId: string; amountCents: number }) {
  if (!p.amountCents || p.amountCents <= 0) return;
  const db = await getDb();
  const [r] = await db
    .select({ affiliateId: s.affiliateReferral.affiliateId, firstPaidAt: s.affiliateReferral.firstPaidAt, rate: s.affiliate.rate, status: s.affiliate.status, ownerId: s.affiliate.userId })
    .from(s.affiliateReferral)
    .innerJoin(s.affiliate, eq(s.affiliate.id, s.affiliateReferral.affiliateId))
    .where(eq(s.affiliateReferral.userId, p.userId));
  if (!r || r.ownerId === p.userId || r.status === "rejected") return;
  const settings = await getAffiliateSettings();
  const rate = r.rate ?? settings.rate;
  await db
    .insert(s.affiliateCommission)
    .values({
      id: uid("com"),
      affiliateId: r.affiliateId,
      userId: p.userId,
      purchaseId: p.id,
      productId: p.productId,
      saleCents: p.amountCents,
      rate,
      amountCents: Math.floor((p.amountCents * rate) / 100),
      availableAt: new Date(Date.now() + settings.holdDays * 86400000),
    })
    .onConflictDoNothing();
  if (!r.firstPaidAt) await db.update(s.affiliateReferral).set({ firstPaidAt: new Date() }).where(eq(s.affiliateReferral.userId, p.userId));
}

/** Refunds: the partner's share is taken back (or held against the next payout if it was already paid). */
export async function voidCommissionForPurchase(purchaseId: string, note = "Payment refunded") {
  const db = await getDb();
  const [c] = await db.select().from(s.affiliateCommission).where(eq(s.affiliateCommission.purchaseId, purchaseId));
  if (!c || c.status === "void") return;
  if (c.status === "paid") {
    await db.insert(s.affiliateCommission).values({ id: uid("com"), affiliateId: c.affiliateId, userId: c.userId, purchaseId: `${purchaseId}_refund`, productId: c.productId, saleCents: -c.saleCents, rate: c.rate, amountCents: -c.amountCents, status: "approved", availableAt: new Date(), note }).onConflictDoNothing();
  } else await db.update(s.affiliateCommission).set({ status: "void", note }).where(eq(s.affiliateCommission.id, c.id));
}

/** Pending commissions become payable once the refund window has passed. */
export async function matureCommissions() {
  const db = await getDb();
  await db.update(s.affiliateCommission).set({ status: "approved" }).where(and(eq(s.affiliateCommission.status, "pending"), lte(s.affiliateCommission.availableAt, new Date())));
}

export type AffiliateStats = {
  clicks: number;
  clicks30: number;
  signups: number;
  signups30: number;
  paying: number;
  revenueCents: number;
  earnedCents: number;
  pendingCents: number;
  availableCents: number;
  paidCents: number;
  conversion: number;
};

export async function affiliateStats(ids: string[]): Promise<Map<string, AffiliateStats>> {
  const out = new Map<string, AffiliateStats>();
  for (const id of ids) out.set(id, { clicks: 0, clicks30: 0, signups: 0, signups30: 0, paying: 0, revenueCents: 0, earnedCents: 0, pendingCents: 0, availableCents: 0, paidCents: 0, conversion: 0 });
  if (!ids.length) return out;
  await matureCommissions();
  const db = await getDb();
  const d30 = new Date(Date.now() - 30 * 86400000);
  const [clicks, refs, coms] = await Promise.all([
    db
      .select({ id: s.affiliateClick.affiliateId, n: sql<number>`count(*)::int`, n30: sql<number>`count(*) filter (where ${s.affiliateClick.createdAt} >= ${d30.toISOString()}::timestamp)::int` })
      .from(s.affiliateClick)
      .where(inArray(s.affiliateClick.affiliateId, ids))
      .groupBy(s.affiliateClick.affiliateId),
    db
      .select({ id: s.affiliateReferral.affiliateId, n: sql<number>`count(*)::int`, n30: sql<number>`count(*) filter (where ${s.affiliateReferral.createdAt} >= ${d30.toISOString()}::timestamp)::int`, paying: sql<number>`count(${s.affiliateReferral.firstPaidAt})::int` })
      .from(s.affiliateReferral)
      .where(inArray(s.affiliateReferral.affiliateId, ids))
      .groupBy(s.affiliateReferral.affiliateId),
    db
      .select({ id: s.affiliateCommission.affiliateId, status: s.affiliateCommission.status, sale: sql<number>`coalesce(sum(${s.affiliateCommission.saleCents}),0)::int`, amt: sql<number>`coalesce(sum(${s.affiliateCommission.amountCents}),0)::int` })
      .from(s.affiliateCommission)
      .where(inArray(s.affiliateCommission.affiliateId, ids))
      .groupBy(s.affiliateCommission.affiliateId, s.affiliateCommission.status),
  ]);
  for (const c of clicks) Object.assign(out.get(c.id)!, { clicks: Number(c.n), clicks30: Number(c.n30) });
  for (const r of refs) Object.assign(out.get(r.id)!, { signups: Number(r.n), signups30: Number(r.n30), paying: Number(r.paying) });
  for (const c of coms) {
    const st = out.get(c.id)!;
    if (c.status === "void") continue;
    st.revenueCents += Number(c.sale);
    st.earnedCents += Number(c.amt);
    if (c.status === "pending") st.pendingCents += Number(c.amt);
    if (c.status === "approved") st.availableCents += Number(c.amt);
    if (c.status === "paid") st.paidCents += Number(c.amt);
  }
  for (const st of out.values()) st.conversion = st.clicks ? st.signups / st.clicks : 0;
  return out;
}

/** Clicks, signups and earnings per day for the last n days. */
export async function dailySeries(affiliateId: string | null, days = 30) {
  const db = await getDb();
  const from = new Date(Date.now() - (days - 1) * 86400000);
  from.setUTCHours(0, 0, 0, 0);
  const day = (col: unknown) => sql<string>`to_char(${col}, 'YYYY-MM-DD')`;
  const w = <T,>(col: T, aff: unknown) => (affiliateId ? and(gte(col as never, from), eq(aff as never, affiliateId)) : gte(col as never, from));
  const [c, r, m] = await Promise.all([
    db.select({ d: day(s.affiliateClick.createdAt), n: sql<number>`count(*)::int` }).from(s.affiliateClick).where(w(s.affiliateClick.createdAt, s.affiliateClick.affiliateId)).groupBy(sql`1`),
    db.select({ d: day(s.affiliateReferral.createdAt), n: sql<number>`count(*)::int` }).from(s.affiliateReferral).where(w(s.affiliateReferral.createdAt, s.affiliateReferral.affiliateId)).groupBy(sql`1`),
    db
      .select({ d: day(s.affiliateCommission.createdAt), n: sql<number>`coalesce(sum(${s.affiliateCommission.amountCents}),0)::int` })
      .from(s.affiliateCommission)
      .where(and(w(s.affiliateCommission.createdAt, s.affiliateCommission.affiliateId), sql`${s.affiliateCommission.status} <> 'void'`))
      .groupBy(sql`1`),
  ]);
  const map = (rows: { d: string; n: number }[]) => new Map(rows.map((x) => [x.d, Number(x.n)]));
  const cm = map(c), rm = map(r), mm = map(m);
  return Array.from({ length: days }, (_, i) => {
    const d = new Date(from.getTime() + i * 86400000).toISOString().slice(0, 10);
    return { day: d, clicks: cm.get(d) ?? 0, signups: rm.get(d) ?? 0, earnedCents: mm.get(d) ?? 0 };
  });
}

export async function recentReferrals(affiliateId: string, limit = 20) {
  const db = await getDb();
  return db
    .select({ userId: s.affiliateReferral.userId, name: s.user.name, createdAt: s.affiliateReferral.createdAt, trialStartedAt: s.affiliateReferral.trialStartedAt, firstPaidAt: s.affiliateReferral.firstPaidAt })
    .from(s.affiliateReferral)
    .innerJoin(s.user, eq(s.user.id, s.affiliateReferral.userId))
    .where(eq(s.affiliateReferral.affiliateId, affiliateId))
    .orderBy(desc(s.affiliateReferral.createdAt))
    .limit(limit);
}

export async function commissionsFor(affiliateId: string, limit = 50) {
  const db = await getDb();
  return db.select().from(s.affiliateCommission).where(eq(s.affiliateCommission.affiliateId, affiliateId)).orderBy(desc(s.affiliateCommission.createdAt)).limit(limit);
}

export async function payoutsFor(affiliateId: string) {
  const db = await getDb();
  return db.select().from(s.affiliatePayout).where(eq(s.affiliatePayout.affiliateId, affiliateId)).orderBy(desc(s.affiliatePayout.createdAt));
}

/** "George B." style masking, so partners see progress without seeing who their viewers are. */
export function maskName(name: string) {
  const [a, b] = name.trim().split(/\s+/);
  return b ? `${a} ${b[0]}.` : a || "Viewer";
}

export function partnerUrl(handle: string) {
  const base = (process.env.NEXT_PUBLIC_APP_URL ?? "https://www.flimza.com").replace(/\/$/, "");
  return `${base}/${handle}`;
}

export function shortPartnerUrl(handle: string) {
  return `flimza.com/${handle}`;
}
