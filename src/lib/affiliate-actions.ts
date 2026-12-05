"use server";
import { ownerAlert, tg } from "./telegram";
import { escapeHtml, tooMany } from "./rate-limit";
import { and, eq, inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb, schema as s } from "./db";
import { getViewer } from "./session";
import { getAffiliateForUser, getAffiliateSettings, handleAvailable, normalizeHandle, partnerUrl, recordCommission, matureCommissions } from "./affiliate";
import type { AffiliateSocials } from "./db/schema";
import { notify } from "./notify";
import { sendEmail } from "./email";
import { uid } from "./utils";

type R<T = object> = ({ ok: true } & T) | { ok: false; error: string };

const clean = (v: unknown, max = 300) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const url = (v: unknown) => {
  const t = clean(v, 200);
  if (!t) return "";
  return /^https?:\/\//i.test(t) ? t : `https://${t.replace(/^@/, "")}`;
};
const emailOk = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

/* ───────── partner side ───────── */

export async function checkHandle(raw: string): Promise<R<{ handle: string }>> {
  if (await tooMany("handle", 120, 600)) return { ok: false, error: "Too many checks. Please wait a moment." };
  const v = await getViewer();
  const handle = normalizeHandle(raw);
  const mine = v ? await getAffiliateForUser(v.id) : null;
  const r = await handleAvailable(handle, mine?.id);
  return r.ok ? { ok: true, handle } : { ok: false, error: r.error };
}

export type Application = {
  displayName: string;
  handle: string;
  country: string;
  phone: string;
  whatsapp: string; // number, or "none"
  telegram: string; // @username, or "none"
  socials: AffiliateSocials;
  audience: string;
  niche: string;
  pitch: string;
  payoutMethod: string;
  payoutEmail: string;
  contactEmail: string;
  agree: boolean;
};

export async function applyAffiliate(input: Application): Promise<R> {
  try {
    const v = await getViewer();
    if (!v) return { ok: false, error: "Please sign in first." };
    if (await tooMany("apply", 8, 3600, v.id)) return { ok: false, error: "Too many tries. Please wait a little and try again." };
    const settings = await getAffiliateSettings();
    if (!settings.open) return { ok: false, error: "Applications are closed right now." };
    if (!input.agree) return { ok: false, error: "Please accept the partner terms." };
    const displayName = clean(input.displayName, 60);
    if (displayName.length < 2) return { ok: false, error: "Add the name your audience knows you by." };
    const contactEmail = clean(input.contactEmail, 120).toLowerCase();
    if (!emailOk(contactEmail)) return { ok: false, error: "Add an email where we can reach you." };
    const phone = clean(input.phone, 30);
    if (phone.replace(/\D/g, "").length < 7) return { ok: false, error: "Add a phone number with country code." };
    const whatsapp = input.whatsapp === "none" ? "none" : clean(input.whatsapp, 30);
    if (whatsapp !== "none" && whatsapp.replace(/\D/g, "").length < 7) return { ok: false, error: "Add your WhatsApp number, or choose that you don't have WhatsApp." };
    const telegram = input.telegram === "none" ? "none" : clean(input.telegram, 40).replace(/^https?:\/\/t\.me\//i, "@");
    if (telegram !== "none" && telegram.replace(/^@/, "").length < 3) return { ok: false, error: "Add your Telegram username, or choose that you don't have Telegram." };
    const socials: AffiliateSocials = {};
    for (const k of ["tiktok", "instagram", "youtube", "x", "facebook", "website", "other"] as const) {
      const u = url(input.socials?.[k]);
      if (u) socials[k] = u;
    }
    if (!Object.keys(socials).length) return { ok: false, error: "Add at least one social profile or website." };
    const pitch = clean(input.pitch, 1500);
    if (pitch.length < 20) return { ok: false, error: "Tell us a little more about how you'll share Flimza." };
    const payoutEmail = clean(input.payoutEmail, 120);
    if (!emailOk(payoutEmail)) return { ok: false, error: "Add the email where you want to be paid." };
    const existing = await getAffiliateForUser(v.id);
    if (existing && existing.status !== "rejected") return { ok: false, error: "You already applied." };
    const handle = normalizeHandle(input.handle);
    const h = await handleAvailable(handle, existing?.id);
    if (!h.ok) return { ok: false, error: `Link name: ${h.error}` };
    const db = await getDb();
    const row = {
      handle,
      status: "pending",
      displayName,
      email: contactEmail,
      country: clean(input.country, 60),
      phone,
      whatsapp,
      telegram: telegram === "none" || telegram.startsWith("@") ? telegram : `@${telegram}`,
      socials,
      audience: clean(input.audience, 40),
      niche: clean(input.niche, 80),
      pitch,
      payoutMethod: ["paypal", "wise", "other"].includes(input.payoutMethod) ? input.payoutMethod : "paypal",
      payoutEmail,
      reviewNote: "",
      updatedAt: new Date(),
      createdAt: new Date(),
    };
    if (existing) await db.update(s.affiliate).set(row).where(eq(s.affiliate.id, existing.id));
    else await db.insert(s.affiliate).values({ id: uid("aff"), userId: v.id, ...row });
    const staff = await db.select({ id: s.user.id }).from(s.user).where(eq(s.user.role, "admin"));
    await ownerAlert("🤝 New partner application", [
      `👤 <b>${tg(displayName)}</b> · flimza.com/${tg(handle)}`,
      `✉️ ${tg(contactEmail)}${contactEmail !== v.email.toLowerCase() ? ` (account: ${tg(v.email)})` : ""}`,
      `📞 ${tg(phone)}`,
      row.country ? `📍 ${tg(row.country)}` : "",
      `👥 Audience: ${tg(row.audience || "n/a")}${row.niche ? ` · ${tg(row.niche)}` : ""}`,
      `🔗 ${Object.entries(socials).map(([k, u]) => `<a href="${tg(u)}">${k}</a>`).join(" · ")}`,
      telegram !== "none" ? `✈️ Telegram: ${tg(row.telegram)}` : "",
      `<i>${tg(pitch.slice(0, 400))}</i>`,
    ], "/admin/affiliates/applications");
    await notify(staff.map((x) => x.id), { kind: "affiliate", title: `New partner application: ${displayName}`, body: `flimza.com/${handle}`, href: "/admin/affiliates/applications" });
    await sendEmail(contactEmail, "We got your Flimza partner application", `<p>Hi ${escapeHtml(displayName)},</p><p>Thanks for applying to the Flimza Partner Program. We review every application by hand and usually reply within 2 business days.</p><p>Your requested link: <b>flimza.com/${handle}</b></p><p>George<br>Flimza</p>`);
    revalidatePath("/partners/dashboard");
    return { ok: true };
  } catch (e) {
    console.error(e);
    return { ok: false, error: "Something went wrong. Please try again." };
  }
}

export async function updateMyPage(input: { displayName: string; headline: string; avatarUrl: string }): Promise<R> {
  const v = await getViewer();
  const a = v ? await getAffiliateForUser(v.id) : null;
  if (!a) return { ok: false, error: "No partner account." };
  const displayName = clean(input.displayName, 60);
  if (displayName.length < 2) return { ok: false, error: "Add your name." };
  const avatar = clean(input.avatarUrl, 400);
  if (avatar && !/^https:\/\//.test(avatar)) return { ok: false, error: "Photo link must start with https://" };
  const db = await getDb();
  await db.update(s.affiliate).set({ displayName, headline: clean(input.headline, 220), avatarUrl: avatar || null, updatedAt: new Date() }).where(eq(s.affiliate.id, a.id));
  revalidatePath(`/${a.handle}`);
  revalidatePath("/partners/dashboard");
  return { ok: true };
}

export async function updatePayout(input: { payoutMethod: string; payoutEmail: string }): Promise<R> {
  const v = await getViewer();
  const a = v ? await getAffiliateForUser(v.id) : null;
  if (!a) return { ok: false, error: "No partner account." };
  const payoutEmail = clean(input.payoutEmail, 120);
  if (!emailOk(payoutEmail)) return { ok: false, error: "Enter a valid email." };
  const db = await getDb();
  await db.update(s.affiliate).set({ payoutMethod: ["paypal", "wise", "other"].includes(input.payoutMethod) ? input.payoutMethod : "paypal", payoutEmail, updatedAt: new Date() }).where(eq(s.affiliate.id, a.id));
  return { ok: true };
}

/* ───────── Affiliate Suite (admin) ───────── */

async function admin() {
  const v = await getViewer();
  if (!v || v.role !== "admin") throw new Error("forbidden");
  return v;
}

function wrap<A extends unknown[], T extends object>(fn: (...a: A) => Promise<R<T>>) {
  return async (...a: A): Promise<R<T>> => {
    try {
      return await fn(...a);
    } catch (e) {
      if (e instanceof Error && e.message === "forbidden") return { ok: false, error: "Admins only." };
      console.error(e);
      return { ok: false, error: e instanceof Error ? e.message : "Something went wrong." };
    }
  };
}

export const reviewAffiliate = wrap(async (id: string, decision: "approve" | "reject", opts: { note?: string; handle?: string; rate?: number | null } = {}): Promise<R> => {
  const me = await admin();
  const db = await getDb();
  const [a] = await db.select().from(s.affiliate).where(eq(s.affiliate.id, id));
  if (!a) return { ok: false, error: "Not found." };
  const note = clean(opts.note, 600);
  if (decision === "approve") {
    const handle = opts.handle ? normalizeHandle(opts.handle) : a.handle;
    const h = await handleAvailable(handle, a.id);
    if (!h.ok) return { ok: false, error: h.error };
    const rate = opts.rate == null ? null : Math.max(1, Math.min(90, Math.round(opts.rate)));
    await db.update(s.affiliate).set({ status: "approved", handle, rate, reviewNote: note, reviewedBy: me.name, reviewedAt: new Date(), approvedAt: a.approvedAt ?? new Date(), updatedAt: new Date() }).where(eq(s.affiliate.id, id));
    await notify([a.userId], { kind: "affiliate", title: "You're in! Welcome to the Flimza Partner Program", body: `Your page is live at flimza.com/${handle}`, href: "/partners/dashboard" });
    await sendEmail(a.email, "You're approved: welcome to Flimza Partners", `<p>Hi ${escapeHtml(a.displayName)},</p><p>Great news, you're approved. Your personal page is live:</p><p><a href="${partnerUrl(handle)}"><b>flimza.com/${handle}</b></a></p><p>Everyone who joins through it gets their first month of Flimza Pass free, and you earn ${rate ?? (await getAffiliateSettings()).rate}% of everything they pay, for as long as they stay.</p><p>Track clicks, signups and earnings in your <a href="${partnerUrl("partners/dashboard")}">partner dashboard</a>.</p><p>George<br>Flimza</p>`);
    revalidatePath(`/${handle}`);
  } else {
    await db.update(s.affiliate).set({ status: "rejected", reviewNote: note, reviewedBy: me.name, reviewedAt: new Date(), updatedAt: new Date() }).where(eq(s.affiliate.id, id));
    await notify([a.userId], { kind: "affiliate", title: "Update on your partner application", body: note || "We can't approve it right now.", href: "/partners/dashboard" });
    await sendEmail(a.email, "Your Flimza partner application", `<p>Hi ${escapeHtml(a.displayName)},</p><p>Thank you for applying. We can't approve your application right now.${note ? `</p><p>${escapeHtml(note)}` : ""}</p><p>You're welcome to apply again later.</p><p>George<br>Flimza</p>`);
    revalidatePath(`/${a.handle}`);
  }
  revalidatePath("/admin/affiliates");
  return { ok: true };
});

export const setAffiliateStatus = wrap(async (id: string, status: "approved" | "paused"): Promise<R> => {
  await admin();
  const db = await getDb();
  const [a] = await db.update(s.affiliate).set({ status, updatedAt: new Date() }).where(eq(s.affiliate.id, id)).returning();
  if (a) revalidatePath(`/${a.handle}`);
  return { ok: true };
});

export const editAffiliate = wrap(async (id: string, input: { handle: string; displayName: string; headline: string; avatarUrl: string; rate: number | null; payoutEmail: string; payoutMethod: string }): Promise<R> => {
  await admin();
  const db = await getDb();
  const [a] = await db.select().from(s.affiliate).where(eq(s.affiliate.id, id));
  if (!a) return { ok: false, error: "Not found." };
  const handle = normalizeHandle(input.handle);
  const h = await handleAvailable(handle, id);
  if (!h.ok) return { ok: false, error: h.error };
  const rate = input.rate == null || Number.isNaN(input.rate) ? null : Math.max(1, Math.min(90, Math.round(input.rate)));
  await db
    .update(s.affiliate)
    .set({ handle, displayName: clean(input.displayName, 60) || a.displayName, headline: clean(input.headline, 220), avatarUrl: clean(input.avatarUrl, 400) || null, rate, payoutEmail: clean(input.payoutEmail, 120), payoutMethod: input.payoutMethod || a.payoutMethod, updatedAt: new Date() })
    .where(eq(s.affiliate.id, id));
  revalidatePath(`/${a.handle}`);
  revalidatePath(`/${handle}`);
  return { ok: true };
});

export const voidCommission = wrap(async (id: string, note: string): Promise<R> => {
  await admin();
  const db = await getDb();
  const [c] = await db.select().from(s.affiliateCommission).where(eq(s.affiliateCommission.id, id));
  if (!c) return { ok: false, error: "Not found." };
  if (c.status === "paid") return { ok: false, error: "Already paid out." };
  await db.update(s.affiliateCommission).set({ status: "void", note: clean(note, 200) || "Voided by admin" }).where(eq(s.affiliateCommission.id, id));
  return { ok: true };
});

/** Pays everything approved for one partner and records the payout. */
export const recordPayout = wrap(async (affiliateId: string, reference: string): Promise<R<{ amountCents: number }>> => {
  const me = await admin();
  await matureCommissions();
  const db = await getDb();
  const [a] = await db.select().from(s.affiliate).where(eq(s.affiliate.id, affiliateId));
  if (!a) return { ok: false, error: "Not found." };
  const due = await db.select().from(s.affiliateCommission).where(and(eq(s.affiliateCommission.affiliateId, affiliateId), eq(s.affiliateCommission.status, "approved")));
  const amountCents = due.reduce((t, c) => t + c.amountCents, 0);
  if (amountCents <= 0) return { ok: false, error: "Nothing to pay yet." };
  const payoutId = uid("pay");
  await db.insert(s.affiliatePayout).values({ id: payoutId, affiliateId, amountCents, method: a.payoutMethod, reference: clean(reference, 120), paidBy: me.name });
  await db.update(s.affiliateCommission).set({ status: "paid", payoutId }).where(inArray(s.affiliateCommission.id, due.map((c) => c.id)));
  const pretty = `$${(amountCents / 100).toFixed(2)}`;
  await notify([a.userId], { kind: "affiliate", title: `You were paid ${pretty}`, body: `Sent to your ${a.payoutMethod === "wise" ? "Wise" : a.payoutMethod === "paypal" ? "PayPal" : "payout"} account`, href: "/partners/dashboard" });
  await sendEmail(a.email, `Flimza partner payout: ${pretty}`, `<p>Hi ${escapeHtml(a.displayName)},</p><p>We just sent <b>${pretty}</b> to ${escapeHtml(a.payoutEmail)}.${reference ? ` Reference: ${escapeHtml(clean(reference, 120))}.` : ""}</p><p>Thanks for sharing Flimza.</p>`, { sender: "system" });
  return { ok: true, amountCents };
});

export const saveAffiliateSettings = wrap(async (input: { open: boolean; rate: number; cookieDays: number; holdDays: number; minPayoutCents: number; trialDays: number }): Promise<R> => {
  await admin();
  const n = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(Number(x) || 0)));
  const db = await getDb();
  const row = { open: !!input.open, rate: n(input.rate, 1, 90), cookieDays: n(input.cookieDays, 1, 365), holdDays: n(input.holdDays, 0, 120), minPayoutCents: n(input.minPayoutCents, 0, 1000000), trialDays: n(input.trialDays, 0, 90), updatedAt: new Date() };
  await db.insert(s.affiliateSettings).values({ id: "default", ...row }).onConflictDoUpdate({ target: s.affiliateSettings.id, set: row });
  return { ok: true };
});

/** Development only: pretend a referred viewer paid, to see commissions flow without Stripe. */
export const simulateReferredPayment = wrap(async (affiliateId: string): Promise<R> => {
  await admin();
  if (process.env.NODE_ENV === "production") return { ok: false, error: "Only in development." };
  const db = await getDb();
  const [ref] = await db.select().from(s.affiliateReferral).where(eq(s.affiliateReferral.affiliateId, affiliateId)).orderBy(sql`random()`).limit(1);
  if (!ref) return { ok: false, error: "No referred viewers yet. Sign up through the partner page first." };
  const id = uid("pur");
  await db.insert(s.purchase).values({ id, userId: ref.userId, productId: "pass_month", amountCents: 1999, provider: "test", providerRef: uid("sim") });
  await recordCommission({ id, userId: ref.userId, productId: "pass_month", amountCents: 1999 });
  return { ok: true };
});

/** Development only: skip the refund window so a commission can be paid right away. */
export const releaseHeld = wrap(async (affiliateId: string): Promise<R> => {
  await admin();
  if (process.env.NODE_ENV === "production") return { ok: false, error: "Only in development." };
  const db = await getDb();
  await db.update(s.affiliateCommission).set({ availableAt: new Date() }).where(and(eq(s.affiliateCommission.affiliateId, affiliateId), eq(s.affiliateCommission.status, "pending")));
  await matureCommissions();
  return { ok: true };
});
