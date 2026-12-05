import type Stripe from "stripe";
import { eq } from "drizzle-orm";
import { stripe } from "@/lib/stripe";
import { env } from "@/lib/env";
import { fulfill, extendPass, startReferralTrial } from "@/lib/wallet";
import { recordCommission, voidCommissionForPurchase } from "@/lib/affiliate";
import { getDb, schema as s } from "@/lib/db";
import { getPostHogServerClient } from "@/lib/posthog-server";

async function captureRevenueEvent(userId: string, event: "checkout_completed" | "subscription_renewed", properties: Record<string, unknown>) {
  const posthog = getPostHogServerClient();
  if (!posthog) return;
  posthog.capture({ distinctId: userId, event, properties });
  await posthog.flush().catch(() => {});
}

export async function POST(req: Request) {
  if (!stripe || !env.stripeWebhookSecret) return new Response("Stripe not configured", { status: 400 });
  const sig = req.headers.get("stripe-signature") ?? "";
  let evt: Stripe.Event;
  try {
    evt = stripe.webhooks.constructEvent(await req.text(), sig, env.stripeWebhookSecret);
  } catch {
    return new Response("Bad signature", { status: 400 });
  }
  const db = await getDb();
  switch (evt.type) {
    case "checkout.session.completed": {
      const cs = evt.data.object;
      const userId = cs.metadata?.userId;
      const productId = cs.metadata?.productId;
      const [existingPurchase] = await db.select({ id: s.purchase.id }).from(s.purchase).where(eq(s.purchase.providerRef, cs.id));
      if (!existingPurchase && userId && cs.metadata?.trialDays && cs.payment_status === "no_payment_required") {
        const trialDays = Number(cs.metadata.trialDays);
        await startReferralTrial(userId, "stripe", cs.id, trialDays);
        if (cs.subscription) await db.update(s.wallet).set({ stripeSubscriptionId: String(cs.subscription) }).where(eq(s.wallet.userId, userId));
        await captureRevenueEvent(userId, "checkout_completed", { product_id: productId ?? "pass_month", amount_cents: 0, trial_days: trialDays, provider: "stripe", $insert_id: `stripe:${evt.id}` });
      } else if (!existingPurchase && userId && productId && cs.payment_status === "paid") {
        await fulfill(userId, productId, "stripe", cs.id, cs.amount_total ?? undefined);
        if (cs.subscription) await db.update(s.wallet).set({ stripeSubscriptionId: String(cs.subscription) }).where(eq(s.wallet.userId, userId));
        await captureRevenueEvent(userId, "checkout_completed", { product_id: productId, amount_cents: cs.amount_total ?? 0, provider: "stripe", $insert_id: `stripe:${evt.id}` });
      }
      break;
    }
    case "invoice.paid": {
      // renewals: extend the pass to the end of the new period
      const inv = evt.data.object as Stripe.Invoice & { subscription_details?: { metadata?: Record<string, string> } };
      const meta = inv.parent?.subscription_details?.metadata ?? inv.subscription_details?.metadata;
      const line = inv.lines?.data?.[0];
      if (meta?.userId && meta.productId && inv.billing_reason === "subscription_cycle" && line?.period?.end) {
        const [existingRenewal] = await db.select({ id: s.purchase.id }).from(s.purchase).where(eq(s.purchase.providerRef, inv.id));
        if (!existingRenewal) {
          await extendPass(meta.userId, meta.productId, 0, new Date(line.period.end * 1000));
          await db.insert(s.purchase).values({ id: `pur_${inv.id}`, userId: meta.userId, productId: meta.productId, amountCents: inv.amount_paid, provider: "stripe", providerRef: inv.id ?? null });
          await recordCommission({ id: `pur_${inv.id}`, userId: meta.userId, productId: meta.productId, amountCents: inv.amount_paid });
          await captureRevenueEvent(meta.userId, "subscription_renewed", { product_id: meta.productId, amount_cents: inv.amount_paid, provider: "stripe", $insert_id: `stripe:${evt.id}` });
        }
      }
      break;
    }
    case "charge.refunded": {
      // take back the partner's share of a refunded payment
      const ch = evt.data.object as Stripe.Charge & { invoice?: string | null };
      const refs: string[] = [];
      if (ch.invoice) refs.push(`pur_${ch.invoice}`);
      if (ch.payment_intent) {
        const list = await stripe.checkout.sessions.list({ payment_intent: String(ch.payment_intent), limit: 1 }).catch(() => null);
        const csId = list?.data[0]?.id;
        if (csId) {
          const [pur] = await db.select({ id: s.purchase.id }).from(s.purchase).where(eq(s.purchase.providerRef, csId));
          if (pur) refs.push(pur.id);
        }
      }
      for (const id of refs) {
        await db.update(s.purchase).set({ status: "refunded" }).where(eq(s.purchase.id, id));
        await voidCommissionForPurchase(id);
      }
      break;
    }
    case "customer.subscription.deleted": {
      const sub = evt.data.object;
      const userId = sub.metadata?.userId;
      if (userId) await db.update(s.wallet).set({ passUntil: new Date(), stripeSubscriptionId: null }).where(eq(s.wallet.userId, userId));
      break;
    }
  }
  return Response.json({ received: true });
}
