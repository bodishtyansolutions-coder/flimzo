import { desc, eq, sql } from "drizzle-orm";
import { Bars, HBars, Kpi, Panel } from "@/components/admin/charts";
import { getDb, schema as s } from "@/lib/db";
import { dailyRevenue } from "@/lib/metrics";
import { PRODUCTS } from "@/lib/products";
import { requireAdmin } from "@/lib/session";
import { money } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function Revenue() {
  await requireAdmin();
  const db = await getDb();
  const byProduct = await db
    .select({ productId: s.purchase.productId, n: sql<number>`count(*)::int`, cents: sql<number>`sum(${s.purchase.amountCents})::int` })
    .from(s.purchase)
    .where(eq(s.purchase.status, "paid"))
    .groupBy(s.purchase.productId)
    .orderBy(desc(sql`sum(${s.purchase.amountCents})`));
  const recent = await db
    .select({ p: s.purchase, name: s.user.name, email: s.user.email })
    .from(s.purchase)
    .innerJoin(s.user, eq(s.user.id, s.purchase.userId))
    .orderBy(desc(s.purchase.createdAt))
    .limit(50);
  const daily = await dailyRevenue(30);
  const total = byProduct.reduce((a, r) => a + Number(r.cents), 0);
  const orders = byProduct.reduce((a, r) => a + Number(r.n), 0);
  const name = (id: string) => PRODUCTS.find((p) => p.id === id)?.name ?? id;
  const passCents = byProduct.filter((r) => r.productId.startsWith("pass")).reduce((a, r) => a + Number(r.cents), 0);
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-[2rem] font-semibold tracking-[-0.03em]">Revenue</h1>
        <p className="text-sm text-white/56">Paid orders from Stripe, the app stores and test checkout.</p>
      </header>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="All-time revenue" value={money(total)} />
        <Kpi label="Orders" value={orders.toLocaleString()} />
        <Kpi label="Average order" value={money(orders ? Math.round(total / orders) : 0)} />
        <Kpi label="From passes" value={total ? `${Math.round((passCents / total) * 100)}%` : "0%"} sub="the rest is coin packs" />
      </div>
      <div className="grid gap-3 xl:grid-cols-[2fr_1fr]">
        <Panel title="Revenue per day, 30 days"><Bars data={daily} format={(n) => money(n)} label="Revenue per day" /></Panel>
        <Panel title="By product">{byProduct.length ? <HBars rows={byProduct.map((r) => ({ label: name(r.productId), value: Number(r.cents), note: `${r.n} orders` }))} format={(n) => money(n)} /> : <p className="text-sm text-white/45">No orders yet.</p>}</Panel>
      </div>
      <Panel title="Latest orders">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="text-left text-xs text-white/45"><tr><th className="pb-2 font-medium">When</th><th className="font-medium">Customer</th><th className="font-medium">Product</th><th className="font-medium">Source</th><th className="font-medium">Status</th><th className="text-right font-medium">Amount</th></tr></thead>
            <tbody>
              {recent.map(({ p, name: n, email }) => (
                <tr key={p.id} className="border-t border-white/5">
                  <td className="py-2.5 text-white/78">{p.createdAt.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</td>
                  <td>{n} <span className="text-white/45">{email}</span></td>
                  <td>{name(p.productId)}</td>
                  <td className="capitalize text-white/78">{p.provider}</td>
                  <td className="capitalize text-white/78">{p.status}</td>
                  <td className="text-right tabular-nums">{money(p.amountCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!recent.length && <p className="py-6 text-center text-sm text-white/45">No orders yet.</p>}
        </div>
      </Panel>
    </div>
  );
}
