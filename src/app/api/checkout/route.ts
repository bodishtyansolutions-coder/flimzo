import { eq } from "drizzle-orm";
import { getViewer } from "@/lib/session";
import { getProduct } from "@/lib/products";
import { stripe } from "@/lib/stripe";
import { env } from "@/lib/env";
import { getDb, schema as s } from "@/lib/db";
import { getWallet } from "@/lib/wallet";
import { freeMonthOffer } from "@/lib/affiliate";
import { limit } from "@/lib/rate-limit";
import { hasCampaignOffer, OFFER_PCT } from "@/lib/campaign";

export async function POST(req: Request) {
  const v = await getViewer();
  if (!v) return Response.json({ error: "login" }, { status: 401 });
  const slow = await limit("checkout", 20, 600, v.id);
  if (slow) return slow;
  const { productId, back } = await req.json().catch(() => ({}));
  const p = getProduct(productId);
  if (!p) return Response.json({ error: "Unknown product" }, { status: 400 });
  const safeBack = typeof back === "string" && back.startsWith("/") && !back.startsWith("//") ? back : null;
  const success = `${env.appUrl}${safeBack ?? (p.kind === "coins" ? "/wallet" : "/account")}${safeBack?.includes("?") ? "&" : "?"}paid=1`;

  const trial = p.id === "pass_month" ? await freeMonthOffer(v.id) : null;
  // founder email offer: a discount on the first month of the monthly Pass
  const campaignOffer = !trial && p.id === "pass_month" && (await hasCampaignOffer(v.id));

  if (!stripe) {
    if (process.env.NODE_ENV === "production" && process.env.ALLOW_TEST_CHECKOUT !== "1") return Response.json({ error: "Payments are not open yet." }, { status: 503 });
    // Local test checkout (no Stripe keys yet)
    const u = new URLSearchParams({ product: p.id, ...(safeBack ? { back: safeBack } : {}) });
    return Response.json({ url: `/checkout/test?${u}` });
  }

  await getWallet(v.id);
  const db = await getDb();
  const [w] = await db.select().from(s.wallet).where(eq(s.wallet.userId, v.id));
  let customer = w.stripeCustomerId ?? undefined;
  if (!customer) {
    const c = await stripe.customers.create({ email: v.email, name: v.name, metadata: { userId: v.id } });
    customer = c.id;
    await db.update(s.wallet).set({ stripeCustomerId: customer }).where(eq(s.wallet.userId, v.id));
  }

  const session =
    p.kind === "coins"
      ? await stripe.checkout.sessions.create({
          mode: "payment",
          customer,
          client_reference_id: v.id,
          metadata: { userId: v.id, productId: p.id },
          line_items: [{ quantity: 1, price_data: { currency: "usd", unit_amount: p.priceCents, product_data: { name: `Flimza ${p.name}: ${p.coins + p.bonus} coins` } } }],
          success_url: success,
          cancel_url: `${env.appUrl}/wallet`,
          allow_promotion_codes: true,
        })
      : await stripe.checkout.sessions.create({
          mode: "subscription",
          customer,
          client_reference_id: v.id,
          metadata: { userId: v.id, productId: p.id, ...(trial ? { trialDays: String(trial.days) } : {}) },
          // partner offer: first month free, card required, renews automatically afterwards
          subscription_data: { metadata: { userId: v.id, productId: p.id }, ...(trial ? { trial_period_days: trial.days } : {}) },
          ...(trial ? { payment_method_collection: "always" as const } : {}),
          line_items: [{ quantity: 1, price_data: { currency: "usd", unit_amount: p.priceCents, recurring: { interval: p.interval }, product_data: { name: `Flimza Pass (${p.name})` } } }],
          ...(trial ? {} : campaignOffer ? { discounts: [{ coupon: await campaignCoupon() }] } : p.introCents ? { discounts: [{ coupon: await introCoupon(p.id, p.priceCents - p.introCents) }] } : { allow_promotion_codes: true }),
          success_url: success,
          cancel_url: `${env.appUrl}/pricing`,
        });
  return Response.json({ url: session.url });
}

async function introCoupon(productId: string, amountOff: number) {
  const id = `flimza_intro_${productId}`;
  try {
    await stripe!.coupons.retrieve(id);
  } catch {
    await stripe!.coupons.create({ id, amount_off: amountOff, currency: "usd", duration: "once", name: "First week offer" });
  }
  return id;
}

async function campaignCoupon() {
  const id = `flimza_founder_${OFFER_PCT}`;
  try {
    await stripe!.coupons.retrieve(id);
  } catch {
    await stripe!.coupons.create({ id, percent_off: OFFER_PCT, duration: "once", name: `First month ${OFFER_PCT}% off` });
  }
  return id;
}
