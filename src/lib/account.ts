"use server";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { getDb, schema as s } from "./db";
import { getViewer } from "./session";
import { stripe } from "./stripe";
import { MATURITY, hashPin, pinPassToken } from "./prefs";
import { tooMany } from "./rate-limit";
import { SUBTITLE_LANGUAGES, normalizeLang } from "./languages";

type R = { ok: true } | { ok: false; error: string };
const LANGS = ["en", "es", "pt", "fr", "de", "it", "ro", "tr", "ja", "ko"];

async function upsert(userId: string, set: Partial<typeof s.prefs.$inferInsert>) {
  const db = await getDb();
  await db.insert(s.prefs).values({ userId, ...set }).onConflictDoUpdate({ target: s.prefs.userId, set });
}

export async function setLanguage(kind: "language" | "subtitleLanguage", lang: string): Promise<R> {
  const v = await getViewer();
  if (!v) return { ok: false, error: "Log in first" };
  const known = kind === "language" ? LANGS.includes(lang) : SUBTITLE_LANGUAGES.some((l) => l.code === lang);
  if (!known) return { ok: false, error: "Unsupported language" };
  // picking a subtitle language also turns subtitles on
  await upsert(v.id, kind === "subtitleLanguage" ? { subtitleLanguage: lang, subtitles: true } : { language: lang });
  revalidatePath("/account/settings");
  return { ok: true };
}

/** The choice made in the player. An episode can carry languages that aren't in the Settings list. */
export async function setSubtitles(on: boolean, lang: string): Promise<R> {
  const v = await getViewer();
  if (!v) return { ok: false, error: "Log in first" };
  const tag = normalizeLang(String(lang).slice(0, 20));
  if (typeof on !== "boolean" || !tag) return { ok: false, error: "Unsupported language" };
  await upsert(v.id, { subtitles: on, subtitleLanguage: tag });
  return { ok: true };
}

/** Parental controls: a maturity ceiling plus a 4-digit PIN to watch anything above it. */
export async function setParental(limit: string, pin: string | null): Promise<R> {
  const v = await getViewer();
  if (!v) return { ok: false, error: "Log in first" };
  if (!MATURITY.includes(limit as (typeof MATURITY)[number])) return { ok: false, error: "Pick a rating" };
  if (limit !== "18+" && pin !== null && !/^\d{4}$/.test(pin)) return { ok: false, error: "The PIN needs 4 digits" };
  const db = await getDb();
  const [cur] = await db.select().from(s.prefs).where(eq(s.prefs.userId, v.id));
  if (limit !== "18+" && !pin && !cur?.pinHash) return { ok: false, error: "Set a 4-digit PIN first" };
  await upsert(v.id, { maturityLimit: limit, ...(pin ? { pinHash: hashPin(v.id, pin) } : {}), ...(limit === "18+" ? { pinHash: null } : {}) });
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function unlockWithPin(pin: string): Promise<R> {
  const v = await getViewer();
  if (!v) return { ok: false, error: "Log in first" };
  const db = await getDb();
  // a 4-digit PIN falls to guessing without a cap
  if (await tooMany("pin", 5, 900, v.id)) return { ok: false, error: "Too many tries. Wait 15 minutes and try again." };
  const [p] = await db.select().from(s.prefs).where(eq(s.prefs.userId, v.id));
  if (!p?.pinHash || p.pinHash !== hashPin(v.id, pin)) return { ok: false, error: "Wrong PIN" };
  (await cookies()).set("flz_pin", pinPassToken(v.id, p.pinHash), { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 4, secure: process.env.NODE_ENV === "production" });
  return { ok: true };
}

export async function setAutoRenew(on: boolean): Promise<R> {
  const v = await getViewer();
  if (!v) return { ok: false, error: "Log in first" };
  const db = await getDb();
  const [w] = await db.select().from(s.wallet).where(eq(s.wallet.userId, v.id));
  if (!w) return { ok: false, error: "No plan found" };
  if (stripe && w.stripeSubscriptionId) await stripe.subscriptions.update(w.stripeSubscriptionId, { cancel_at_period_end: !on });
  await db.update(s.wallet).set({ autoRenew: on, updatedAt: new Date() }).where(eq(s.wallet.userId, v.id));
  await db.insert(s.event).values({ userId: v.id, name: on ? "pass_resumed" : "pass_cancelled", props: {} });
  revalidatePath("/account/billing");
  return { ok: true };
}

export async function deleteAccount(confirm: string): Promise<R> {
  const v = await getViewer();
  if (!v) return { ok: false, error: "Log in first" };
  if (confirm.trim().toUpperCase() !== "DELETE") return { ok: false, error: 'Type DELETE to confirm' };
  const db = await getDb();
  const [w] = await db.select().from(s.wallet).where(eq(s.wallet.userId, v.id));
  if (stripe && w?.stripeSubscriptionId) await stripe.subscriptions.cancel(w.stripeSubscriptionId).catch(() => {});
  await db.insert(s.event).values({ userId: null, name: "account_deleted", props: {} });
  await db.delete(s.user).where(eq(s.user.id, v.id));
  const jar = await cookies();
  for (const c of jar.getAll()) if (c.name.includes("session")) jar.delete(c.name);
  return { ok: true };
}
