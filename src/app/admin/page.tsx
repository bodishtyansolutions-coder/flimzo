import Link from "next/link";
import { Bars, HBars, Kpi, Panel } from "@/components/admin/charts";
import { dailyEvents, dailyRevenue, dailySignups, funnel, overview, topSeries } from "@/lib/metrics";
import { requireAdmin } from "@/lib/session";
import { money } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function AdminOverview() {
  await requireAdmin();
  const [o, signups, plays, revenue, f, top] = await Promise.all([overview(), dailySignups(), dailyEvents("episode_started"), dailyRevenue(), funnel(), topSeries()]);
  const conv = o.users ? ((o.payers / o.users) * 100).toFixed(1) : "0";
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-[2rem] font-semibold tracking-[-0.03em]">Overview</h1>
        <p className="text-sm text-white/56">The last 30 days on Flimza.</p>
      </header>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Users" value={o.users.toLocaleString()} sub={`+${o.users7} this week`} />
        <Kpi label="Active today" value={o.active.toLocaleString()} sub={`${o.active30.toLocaleString()} in 30 days`} />
        <Kpi label="Revenue, 30 days" value={money(o.rev30)} sub={`${money(o.revAll)} all time`} />
        <Kpi label="Paying users" value={`${conv}%`} sub={`${o.payers} payers · ${o.passes} active passes`} />
      </div>
      <div className="grid gap-3 xl:grid-cols-3">
        <Panel title="Sign-ups per day"><Bars data={signups} label="Sign-ups per day, last 30 days" /></Panel>
        <Panel title="Episodes started per day"><Bars data={plays} label="Episodes started per day, last 30 days" /></Panel>
        <Panel title="Revenue per day"><Bars data={revenue} format={(n) => money(n)} label="Revenue per day, last 30 days" /></Panel>
      </div>
      <div className="grid gap-3 xl:grid-cols-2">
        <Panel title="Funnel, 30 days" action={<Link href="/admin/analytics" className="text-sm text-white/56 hover:text-white">Details</Link>}>
          <HBars rows={f.map((r, k) => ({ ...r, note: k > 0 && f[k - 1].value ? `${Math.round((r.value / f[k - 1].value) * 100)}%` : undefined }))} />
        </Panel>
        <Panel title="Top series, 30 days">
          {top.length ? <HBars rows={top.map((t) => ({ label: t.title, value: Number(t.plays) }))} /> : <p className="text-sm text-white/45">No plays yet.</p>}
        </Panel>
      </div>
      {o.waiting > 0 && (
        <Link href="/admin/support" className="flex items-center justify-between rounded-[14px] bg-accent/12 p-5 text-accent hover:bg-accent/18">
          <span className="font-medium">{o.waiting} support {o.waiting === 1 ? "chat is" : "chats are"} waiting for a person</span>
          <span>Open inbox</span>
        </Link>
      )}
    </div>
  );
}
