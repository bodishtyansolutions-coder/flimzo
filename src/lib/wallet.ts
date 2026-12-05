import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { getDb, schema as s } from "./db";
import { getProduct } from "./products";
import { uid } from "./utils";

export type WalletInfo = {
  paid: number;
  bonus: number;
  total: number;
  passPlan: string | null;
  passUntil: Date | null;
  passActive: boolean;
  autoRenew: boolean;
  hasStripe: boolean;
};

export async function getWallet(userId: string): Promise<WalletInfo> {
  const db = await getDb();
  let [w] = await db.select().from(s.wallet).where(eq(s.wallet.userId, userId));
  if (!w) {
    // a session can outlive its account for a moment (just deleted): then there is no wallet to make
    await db.insert(s.wallet).values({ userId }).onConflictDoNothing().catch(() => {});
    [w] = await db.select().from(s.wallet).where(eq(s.wallet.userId, userId));
    if (!w) return { paid: 0, bonus: 0, total: 0, passPlan: null, passUntil: null, passActive: false, autoRenew: false, hasStripe: false };
  }
  const passActive = !!w.passUntil && w.passUntil.getTime() > Date.now();
  return {
    paid: w.paidCoins,
    bonus: w.bonusCoins,
    total: w.paidCoins + w.bonusCoins,
    passPlan: w.passPlan,
    passUntil: w.passUntil,
    passActive,
    autoRenew: w.autoRenew,
    hasStripe: !!w.stripeCustomerId,
  };
}

export async function credit(
  userId: string,
  amount: number,
  bucket: "paid" | "bonus",
  kind: string,
  note: string,
  ref?: string,
) {
  const db = await getDb();
  await getWallet(userId);
  await db
    .update(s.wallet)
    .set(
      bucket === "paid"
        ? { paidCoins: sql`${s.wallet.paidCoins} + ${amount}`, updatedAt: new Date() }
        : { bonusCoins: sql`${s.wallet.bonusCoins} + ${amount}`, updatedAt: new Date() },
    )
    .where(eq(s.wallet.userId, userId));
  await db.insert(s.coinTx).values({ userId, amount, bucket, kind, note, ref });
}

export type EpisodeAccess = { allowed: boolean; reason: "free" | "pass" | "unlocked" | "locked" };

export async function episodeAccess(
  userId: string | null,
  ep: { id: string; number: number },
  freeEpisodes: number,
): Promise<EpisodeAccess> {
  if (ep.number <= freeEpisodes) return { allowed: true, reason: "free" };
  if (!userId) return { allowed: false, reason: "locked" };
  const w = await getWallet(userId);
  if (w.passActive) return { allowed: true, reason: "pass" };
  const db = await getDb();
  const [u] = await db
    .select()
    .from(s.unlock)
    .where(and(eq(s.unlock.userId, userId), eq(s.unlock.episodeId, ep.id)));
  return u ? { allowed: true, reason: "unlocked" } : { allowed: false, reason: "locked" };
}

/** Spend coins (bonus first, then paid) to unlock an episode. */
export async function unlockEpisode(userId: string, episodeId: string) {
  const db = await getDb();
  const [ep] = await db
    .select({ id: s.episode.id, number: s.episode.number, seriesId: s.episode.seriesId, price: s.series.coinPrice, free: s.series.freeEpisodes, title: s.series.title })
    .from(s.episode)
    .innerJoin(s.series, eq(s.series.id, s.episode.seriesId))
    .where(eq(s.episode.id, episodeId));
  if (!ep) return { ok: false as const, error: "Episode not found" };
  const access = await episodeAccess(userId, ep, ep.free);
  if (access.allowed) return { ok: true as const, already: true };
  const w = await getWallet(userId);
  if (w.total < ep.price) return { ok: false as const, error: "not_enough_coins", need: ep.price - w.total };
  const fromBonus = Math.min(w.bonus, ep.price);
  const fromPaid = ep.price - fromBonus;
  await db
    .update(s.wallet)
    .set({
      bonusCoins: sql`${s.wallet.bonusCoins} - ${fromBonus}`,
      paidCoins: sql`${s.wallet.paidCoins} - ${fromPaid}`,
      updatedAt: new Date(),
    })
    .where(eq(s.wallet.userId, userId));
  const note = `${ep.title}, episode ${ep.number}`;
  if (fromBonus) await db.insert(s.coinTx).values({ userId, amount: -fromBonus, bucket: "bonus", kind: "unlock", note, ref: episodeId });
  if (fromPaid) await db.insert(s.coinTx).values({ userId, amount: -fromPaid, bucket: "paid", kind: "unlock", note, ref: episodeId });
  await db.insert(s.unlock).values({ userId, episodeId }).onConflictDoNothing();
  await db.insert(s.event).values({ userId, name: "episode_unlocked", props: { episodeId, seriesId: ep.seriesId, coins: ep.price } });
  return { ok: true as const, already: false };
}

/** Grant a purchased product. Idempotent on providerRef. */
export async function fulfill(userId: string, productId: string, provider: string, providerRef: string, amountCents?: number) {
  const db = await getDb();
  const p = getProduct(productId);
  if (!p) throw new Error(`Unknown product ${productId}`);
  const existing = await db.select().from(s.purchase).where(eq(s.purchase.providerRef, providerRef));
  if (existing.length) return;
  const purchaseId = uid("pur");
  await db.insert(s.purchase).values({
    id: purchaseId,
    userId,
    productId,
    amountCents: amountCents ?? p.priceCents,
    provider,
    providerRef,
  });
  if (p.kind === "coins") {
    await credit(userId, p.coins, "paid", "purchase", `${p.name} pack`, providerRef);
    if (p.bonus) await credit(userId, p.bonus, "bonus", "purchase", `${p.name} pack bonus`, providerRef);
  } else {
    await extendPass(userId, p.id, p.days);
  }
  await db.insert(s.event).values({ userId, name: "purchase_completed", props: { productId, amountCents: amountCents ?? p.priceCents, provider } });
  await (await import("./affiliate")).recordCommission({ id: purchaseId, userId, productId, amountCents: amountCents ?? p.priceCents });
}

/** Partner offer: first month of Flimza Pass free. The card is on file and the plan renews after the trial. */
export async function startReferralTrial(userId: string, provider: string, providerRef: string, days: number) {
  const db = await getDb();
  const existing = await db.select().from(s.purchase).where(eq(s.purchase.providerRef, providerRef));
  if (existing.length) return;
  await db.insert(s.purchase).values({ id: uid("pur"), userId, productId: "pass_month", amountCents: 0, provider, providerRef });
  await extendPass(userId, "pass_month", days);
  await (await import("./affiliate")).markTrialStarted(userId);
  await db.insert(s.event).values({ userId, name: "trial_started", props: { days, provider } });
}

export async function extendPass(userId: string, plan: string, days: number, until?: Date) {
  const db = await getDb();
  const w = await getWallet(userId);
  const base = w.passActive && w.passUntil ? w.passUntil.getTime() : Date.now();
  await db
    .update(s.wallet)
    .set({ passPlan: plan, passUntil: until ?? new Date(base + days * 86400000), updatedAt: new Date() })
    .where(eq(s.wallet.userId, userId));
}
