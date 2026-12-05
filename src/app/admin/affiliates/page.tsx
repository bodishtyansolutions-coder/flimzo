import Link from "next/link";
import { desc, sql } from "drizzle-orm";
import { requireAdmin } from "@/lib/session";
import { getDb, schema as s } from "@/lib/db";
import { affiliateStats, dailySeries, getAffiliateSettings, type AffiliateStats } from "@/lib/affiliate";
import { AffNav } from "@/components/affiliates/nav";
import { SettingsForm } from "@/components/affiliates/admin";
import { Bars, Kpi, Panel } from "@/components/admin/charts";
import { money, timeAgo } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata = { title: "Affiliate Suite" };

export default async function AffiliateOverview() {
  await requireAdmin();
  const db = await getDb();
  const [all, settings, days] = await Promise.all([db.select().from(s.affiliate).orderBy(desc(s.affiliate.createdAt)), getAffiliateSettings(), dailySeries(null, 30)]);
  const stats = await affiliateStats(all.map((a) => a.id));
  const by = (st: string) => all.filter((a) => a.status === st);
  const sum = (k: keyof AffiliateStats) => [...stats.values()].reduce((t, x) => t + x[k], 0);
  const [{ trials }] = await db.select({ trials: sql<number>`count(${s.affiliateReferral.trialStartedAt})::int` }).from(s.affiliateReferral);
  const pending = by("pending");
  const top = by("approved")
    .map((a) => ({ a, st: stats.get(a.id)! }))
    .sort((x, y) => y.st.revenueCents - x.st.revenueCents || y.st.signups - x.st.signups)
    .slice(0, 10);
  const owed = [...stats.entries()].filter(([, x]) => x.availableCents >= settings.minPayoutCents).length;

  return (
    <div className="space-y-6">
      <AffNav active="overview" pending={pending.length} />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Active partners" value={String(by("approved").length)} sub={`${pending.length} waiting for review · ${by("paused").length} paused`} />
        <Kpi label="Clicks, 30 days" value={sum("clicks30").toLocaleString()} sub={`${sum("clicks").toLocaleString()} all time`} />
        <Kpi label="Signups from partners" value={sum("signups").toLocaleString()} sub={`${Number(trials)} started the free month · ${sum("paying")} paying`} />
        <Kpi label="Revenue from partners" value={money(sum("revenueCents"))} sub={`Partners earned ${money(sum("earnedCents"))}`} />
        <Kpi label="Ready to pay" value={money(sum("availableCents"))} sub={`${owed} partner${owed === 1 ? "" : "s"} over the ${money(settings.minPayoutCents)} minimum`} />
        <Kpi label="In refund window" value={money(sum("pendingCents"))} sub={`Unlocks after ${settings.holdDays} days`} />
        <Kpi label="Paid out" value={money(sum("paidCents"))} sub="All time" />
        <Kpi label="Net to Flimzo" value={money(sum("revenueCents") - sum("earnedCents"))} sub={`After the ${settings.rate}% partner share`} />
      </div>

      {pending.length > 0 && (
        <Panel title={`${pending.length} application${pending.length === 1 ? "" : "s"} waiting`} action={<Link href="/admin/affiliates/applications" className="text-sm text-white/56 hover:text-white">Review all</Link>}>
          <ul className="divide-y divide-white/[0.06] text-sm">
            {pending.slice(0, 5).map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 py-2.5">
                <Link href={`/admin/affiliates/${a.id}`} className="font-medium hover:underline">{a.displayName} <span className="font-normal text-white/45">flimzo.com/{a.handle}</span></Link>
                <span className="text-white/45">{a.audience} · {timeAgo(a.createdAt)}</span>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title="Clicks on partner links, 30 days"><Bars data={days.map((d) => ({ day: d.day, value: d.clicks }))} label="Clicks per day" /></Panel>
        <Panel title="Signups from partners, 30 days"><Bars data={days.map((d) => ({ day: d.day, value: d.signups }))} label="Signups per day" /></Panel>
      </div>

      <Panel title="Top partners">
        {top.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="text-left text-xs text-white/45">
                <tr><th className="pb-2 font-normal">Partner</th><th className="pb-2 text-right font-normal">Clicks</th><th className="pb-2 text-right font-normal">Signups</th><th className="pb-2 text-right font-normal">Paying</th><th className="pb-2 text-right font-normal">Revenue</th><th className="pb-2 text-right font-normal">Earned</th><th className="pb-2 text-right font-normal">Ready to pay</th></tr>
              </thead>
              <tbody className="tabular-nums">
                {top.map(({ a, st }) => (
                  <tr key={a.id} className="border-t border-white/[0.06]">
                    <td className="py-2.5"><Link href={`/admin/affiliates/${a.id}`} className="font-medium hover:underline">{a.displayName}</Link> <span className="text-white/45">/{a.handle}</span></td>
                    <td className="text-right">{st.clicks.toLocaleString()}</td>
                    <td className="text-right">{st.signups.toLocaleString()}</td>
                    <td className="text-right">{st.paying.toLocaleString()}</td>
                    <td className="text-right">{money(st.revenueCents)}</td>
                    <td className="text-right">{money(st.earnedCents)}</td>
                    <td className="text-right">{money(st.availableCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-white/50">No approved partners yet. Share <Link href="/partners" className="underline">flimzo.com/partners</Link> to get applications.</p>
        )}
      </Panel>

      <SettingsForm s={settings} />
    </div>
  );
}
