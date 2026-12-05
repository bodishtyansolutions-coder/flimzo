import Link from "next/link";
import { desc, eq, sql } from "drizzle-orm";
import { requireAdmin } from "@/lib/session";
import { getDb, schema as s } from "@/lib/db";
import { affiliateStats, getAffiliateSettings } from "@/lib/affiliate";
import { AffNav } from "@/components/affiliates/nav";
import { PayButton } from "@/components/affiliates/admin";
import { Panel } from "@/components/admin/charts";
import { money } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata = { title: "Payouts · Affiliate Suite" };

export default async function Payouts() {
  await requireAdmin();
  const db = await getDb();
  const [all, settings, history, [{ pending }]] = await Promise.all([
    db.select().from(s.affiliate),
    getAffiliateSettings(),
    db.select({ p: s.affiliatePayout, name: s.affiliate.displayName, handle: s.affiliate.handle }).from(s.affiliatePayout).innerJoin(s.affiliate, eq(s.affiliate.id, s.affiliatePayout.affiliateId)).orderBy(desc(s.affiliatePayout.createdAt)).limit(100),
    db.select({ pending: sql<number>`count(*)::int` }).from(s.affiliate).where(eq(s.affiliate.status, "pending")),
  ]);
  const stats = await affiliateStats(all.map((a) => a.id));
  const owed = all.map((a) => ({ a, st: stats.get(a.id)! })).filter((x) => x.st.availableCents > 0).sort((x, y) => y.st.availableCents - x.st.availableCents);
  const due = owed.filter((x) => x.st.availableCents >= settings.minPayoutCents);
  const below = owed.filter((x) => x.st.availableCents < settings.minPayoutCents);

  return (
    <div className="space-y-6">
      <AffNav active="payouts" pending={Number(pending)} />
      <p className="text-sm text-white/56">Commissions become payable {settings.holdDays} days after each payment. Pay everyone over {money(settings.minPayoutCents)} at the start of each month: send the money in PayPal or Wise, then mark it paid here. The partner gets an email and a notification.</p>
      <Panel title={`Due now · ${money(due.reduce((t, x) => t + x.st.availableCents, 0))}`}>
        {due.length ? (
          <ul className="divide-y divide-white/[0.06]">
            {due.map(({ a, st }) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <div>
                  <Link href={`/admin/affiliates/${a.id}`} className="font-medium hover:underline">{a.displayName}</Link>
                  <p className="text-xs text-white/45">{a.payoutMethod === "paypal" ? "PayPal" : a.payoutMethod === "wise" ? "Wise" : "Other"} · {a.payoutEmail}</p>
                </div>
                <PayButton id={a.id} amount={money(st.availableCents)} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-white/50">Nobody is over the minimum right now.</p>
        )}
      </Panel>
      {below.length > 0 && (
        <Panel title="Below the minimum (rolls over)">
          <ul className="divide-y divide-white/[0.06] text-sm">
            {below.map(({ a, st }) => (
              <li key={a.id} className="flex justify-between py-2.5"><Link href={`/admin/affiliates/${a.id}`} className="hover:underline">{a.displayName}</Link><span className="tabular-nums text-white/70">{money(st.availableCents)}</span></li>
            ))}
          </ul>
        </Panel>
      )}
      <Panel title="History">
        {history.length ? (
          <ul className="divide-y divide-white/[0.06] text-sm">
            {history.map(({ p, name }) => (
              <li key={p.id} className="flex justify-between py-2.5"><span>{name} <span className="text-white/45">· {new Date(p.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })} · {p.method}{p.reference && ` · ${p.reference}`}</span></span><b className="tabular-nums">{money(p.amountCents)}</b></li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-white/50">No payouts yet.</p>
        )}
      </Panel>
    </div>
  );
}
