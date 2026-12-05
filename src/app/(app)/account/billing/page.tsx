import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { Crown, CreditCard, Receipt, Coins } from "@/components/icons";
import { Section } from "@/components/account/ui";
import { RenewButton } from "@/components/account/billing";
import { requireViewer } from "@/lib/session";
import { getWallet } from "@/lib/wallet";
import { getDb, schema as s } from "@/lib/db";
import { getProduct } from "@/lib/products";
import { money, cn } from "@/lib/utils";
import { env } from "@/lib/env";

export const metadata = { title: "Billing" };
const fmt = (d: Date) => d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
const KIND: Record<string, string> = { purchase: "Bought", unlock: "Unlocked episode", checkin: "Daily check-in", mission: "Mission", admin: "From the Flimzo team", welcome: "Welcome bonus", referral: "Referral" };

export default async function Billing() {
  const v = await requireViewer("/account/billing");
  const w = await getWallet(v.id);
  const db = await getDb();
  const purchases = await db.select().from(s.purchase).where(eq(s.purchase.userId, v.id)).orderBy(desc(s.purchase.createdAt)).limit(50);
  const tx = await db.select().from(s.coinTx).where(eq(s.coinTx.userId, v.id)).orderBy(desc(s.coinTx.createdAt)).limit(50);
  const plan = getProduct(w.passPlan ?? "");
  return (
    <>
      <Section title="Plan">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <span className="grid size-11 place-items-center rounded-full bg-accent/15 text-accent"><Crown size={20} /></span>
            <div>
              <p className="text-[17px] font-semibold">{w.passActive ? `Flimzo Pass · ${plan?.name ?? ""}` : "Free plan"}</p>
              <p className="text-sm text-white/50">
                {w.passActive
                  ? w.autoRenew
                    ? `Renews ${fmt(w.passUntil!)}${plan ? ` at ${money(plan.priceCents)}` : ""}`
                    : `Cancelled · access until ${fmt(w.passUntil!)}`
                  : "Free episodes plus coins. Upgrade anytime."}
              </p>
            </div>
          </div>
          {w.passActive ? <RenewButton autoRenew={w.autoRenew} until={fmt(w.passUntil!)} /> : <Link href="/pricing" className="btn btn-brand btn-sm">See plans</Link>}
        </div>
      </Section>

      <Section title="Payment method">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <span className="grid size-11 place-items-center rounded-full bg-white/[0.06] text-white/70"><CreditCard size={20} /></span>
            <div>
              <p className="font-medium">{w.hasStripe ? "Card on file with Stripe" : "No card saved"}</p>
              <p className="text-sm text-white/50">{w.hasStripe ? "Update your card or billing address in the secure Stripe portal." : "Cards are saved securely by Stripe the first time you pay."}</p>
            </div>
          </div>
          {w.hasStripe && env.stripeSecret && (
            <form action="/api/billing-portal" method="post"><button className="btn btn-glass btn-sm">Manage card</button></form>
          )}
        </div>
      </Section>

      <Section title="Invoices" desc="Receipts for every payment. Open one to print or save it as a PDF.">
        {purchases.length === 0 ? (
          <p className="flex items-center gap-2 text-sm text-white/50"><Receipt size={16} /> No payments yet.</p>
        ) : (
          <div className="-my-3 divide-y divide-white/[0.06]">
            {purchases.map((p) => {
              const pr = getProduct(p.productId);
              return (
                <div key={p.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{pr?.kind === "pass" ? "Flimzo Pass" : "Coins"} · {pr?.name ?? p.productId}</p>
                    <p className="text-xs text-white/50">{fmt(p.createdAt)} · <span className={cn(p.status === "refunded" && "text-bad")}>{p.status}</span></p>
                  </div>
                  <div className="flex items-center gap-4">
                    <p className="font-semibold tabular-nums">{money(p.amountCents, p.currency)}</p>
                    <Link href={`/account/billing/receipt/${p.id}`} className="text-xs font-medium text-[#8fb3ff] hover:text-white">Receipt</Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Section>

      <Section title="Coin history" desc={`Balance ${w.total.toLocaleString()} coins · ${w.paid.toLocaleString()} bought, ${w.bonus.toLocaleString()} bonus. Bonus coins are spent first.`}>
        {tx.length === 0 ? (
          <p className="flex items-center gap-2 text-sm text-white/50"><Coins size={16} /> No coin activity yet.</p>
        ) : (
          <div className="-my-3 divide-y divide-white/[0.06]">
            {tx.map((t) => (
              <div key={t.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                <div className="min-w-0">
                  <p className="truncate font-medium">{t.note || KIND[t.kind] || t.kind}</p>
                  <p className="text-xs text-white/50">{fmt(t.createdAt)} · {t.bucket === "paid" ? "Bought coins" : "Bonus coins"}</p>
                </div>
                <p className={cn("font-semibold tabular-nums", t.amount > 0 ? "text-good" : "text-white/80")}>{t.amount > 0 ? "+" : ""}{t.amount.toLocaleString()}</p>
              </div>
            ))}
          </div>
        )}
      </Section>
    </>
  );
}
