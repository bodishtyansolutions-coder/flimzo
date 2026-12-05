import { money, ownerAlert, tg } from "@/lib/telegram";
import type Stripe from "stripe";
import { eq } from "drizzle-orm";
import { stripe } from "@/lib/stripe";
import { env } from "@/lib/env";
import { fulfill, extendPass, startReferralTrial } from "@/lib/wallet";
import { recordCommission, voidCommissionForPurchase } from "@/lib/affiliate";
import { getDb, schema as s } from "@/lib/db";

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
      if (userId && cs.metadata?.trialDays && cs.payment_status === "no_payment_required") {
        await startReferralTrial(userId, "stripe", cs.id, Number(cs.metadata.trialDays));
        await ownerAlert("🎟 Referral free month started", [cs.customer_details?.email ? `✉️ ${tg(cs.customer_details.email)}` : "", `${cs.metadata.trialDays} days free, card on file`], "/admin/affiliates");
        if (cs.subscription) await db.update(s.wallet).set({ stripeSubscriptionId: String(cs.subscription) }).where(eq(s.wallet.userId, userId));
      } else if (userId && productId && cs.payment_status === "paid") {
        await fulfill(userId, productId, "stripe", cs.id, cs.amount_total ?? undefined);
        await ownerAlert("💰 New payment", [`<b>${money(cs.amount_total ?? 0, cs.currency ?? "usd")}</b> · ${tg(productId)}`, cs.customer_details?.email ? `✉️ ${tg(cs.customer_details.email)}` : "", cs.customer_details?.address?.country ? `📍 ${tg(cs.customer_details.address.country)}` : ""], "/admin");
        if (cs.subscription) await db.update(s.wallet).set({ stripeSubscriptionId: String(cs.subscription) }).where(eq(s.wallet.userId, userId));
      }
      break;
    }
    case "invoice.paid": {
      // renewals: extend the pass to the end of the new period
      const inv = evt.data.object as Stripe.Invoice & { subscription_details?: { metadata?: Record<string, string> } };
      const meta = inv.parent?.subscription_details?.metadata ?? inv.subscription_details?.metadata;
      const line = inv.lines?.data?.[0];
      if (meta?.userId && meta.productId && inv.billing_reason === "subscription_cycle" && line?.period?.end) {
        await extendPass(meta.userId, meta.productId, 0, new Date(line.period.end * 1000));
        await db.insert(s.purchase).values({ id: `pur_${inv.id}`, userId: meta.userId, productId: meta.productId, amountCents: inv.amount_paid, provider: "stripe", providerRef: inv.id ?? null }).onConflictDoNothing();
        await recordCommission({ id: `pur_${inv.id}`, userId: meta.userId, productId: meta.productId, amountCents: inv.amount_paid });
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
        await ownerAlert("↩️ Payment refunded", [`<b>${money(ch.amount_refunded, ch.currency)}</b>`, `Purchase ${tg(id)}`], "/admin");
        await voidCommissionForPurchase(id);
      }
      break;
    }
    case "customer.subscription.deleted": {
      const sub = evt.data.object;
      const userId = sub.metadata?.userId;
      if (userId) await db.update(s.wallet).set({ passUntil: new Date(), stripeSubscriptionId: null }).where(eq(s.wallet.userId, userId));
      if (userId) await ownerAlert("👋 A Flimza Pass subscription ended", [`Plan: ${tg(sub.metadata?.productId ?? "pass")}`], "/admin");
      break;
    }
  }
  return Response.json({ received: true });
}
