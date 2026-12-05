import Link from "next/link";
import { ExternalLink } from "@/components/icons";
import { Bars, HBars, Panel } from "@/components/admin/charts";
import { dailyEvents, dropOff, eventCounts, funnel, topSeries } from "@/lib/metrics";
import { hogql, posthogAppUrl } from "@/lib/posthog";
import { requireAdmin } from "@/lib/session";
import { listSeries } from "@/lib/catalog";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function Analytics({ searchParams }: { searchParams: Promise<{ series?: string; range?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const range = [7, 30, 90].includes(Number(sp.range)) ? Number(sp.range) : 30;
  const all = await listSeries();
  const top = await topSeries(range);
  const pick = all.find((x) => x.id === sp.series) ?? all.find((x) => x.id === top[0]?.id) ?? all[0];
  const [views, f, events, drop, ph] = await Promise.all([
    dailyEvents("$pageview", range),
    funnel(range),
    eventCounts(range),
    pick ? dropOff(pick.id) : Promise.resolve([]),
    hogql(`select toDate(timestamp) as day, count() as views, count(distinct person_id) as people from events where event = '$pageview' and timestamp > now() - interval ${range} day group by day order by day`),
  ]);
  const first = drop[0]?.n ?? 0;
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[2rem] font-semibold tracking-[-0.03em]">Analytics</h1>
          <p className="text-sm text-white/56">From Flimzo&apos;s own event log. PostHog has the full detail.</p>
        </div>
        <div className="flex items-center gap-2">
          {[7, 30, 90].map((r) => (
            <Link key={r} href={`/admin/analytics?range=${r}${pick ? `&series=${pick.id}` : ""}`} className={cn("pill h-9 px-4", r === range ? "bg-white text-black" : "hover:bg-white/20")}>{r} days</Link>
          ))}
          <a href={posthogAppUrl()} target="_blank" rel="noreferrer" className="btn btn-glass btn-sm gap-1.5">PostHog <ExternalLink size={14} /></a>
        </div>
      </header>

      <Panel title={`Page views per day, ${range} days`}><Bars data={views} label="Page views per day" /></Panel>

      <div className="grid gap-3 xl:grid-cols-2">
        <Panel title="Conversion funnel">
          <HBars rows={f.map((r, k) => ({ ...r, note: k > 0 && f[0].value ? `${((r.value / f[0].value) * 100).toFixed(1)}% of visitors` : undefined }))} />
        </Panel>
        <Panel title="Top series by plays">{top.length ? <HBars rows={top.map((t) => ({ label: t.title, value: Number(t.plays) }))} /> : <p className="text-sm text-white/45">No plays yet.</p>}</Panel>
      </div>

      <Panel
        title="Episode drop-off"
        action={
          <form className="flex gap-2">
            <input type="hidden" name="range" value={range} />
            <select name="series" defaultValue={pick?.id} className="input h-9 w-56 py-0 text-sm">
              {all.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
            </select>
            <button className="btn btn-glass btn-sm h-9">Show</button>
          </form>
        }
      >
        {drop.length ? (
          <>
            <p className="mb-3 text-sm text-white/56">People who started each episode of {pick?.title}. The drop after episode {pick?.freeEpisodes} is the paywall.</p>
            <div className="flex h-40 items-end gap-[2px]">
              {drop.map((d) => (
                <div key={d.number} className="group relative flex h-full flex-1 items-end">
                  <div className={cn("w-full rounded-t-[4px]", d.number <= (pick?.freeEpisodes ?? 6) ? "bg-white/60" : "bg-accent")} style={{ height: `${(d.n / Math.max(1, first)) * 100}%` }} />
                  <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-ink-4 px-2 py-1 text-xs group-hover:block">
                    Ep {d.number}: <b>{d.n}</b> · {first ? Math.round((d.n / first) * 100) : 0}%
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-2 flex gap-4 text-xs text-white/45"><span className="flex items-center gap-1.5"><i className="size-2 rounded-sm bg-white/60" /> Free</span><span className="flex items-center gap-1.5"><i className="size-2 rounded-sm bg-accent" /> Paid</span></p>
          </>
        ) : (
          <p className="text-sm text-white/45">Nobody has watched this series yet.</p>
        )}
      </Panel>

      <div className="grid gap-3 xl:grid-cols-2">
        <Panel title="Events">
          <table className="w-full text-sm">
            <tbody>
              {events.map((e) => (
                <tr key={e.name} className="border-t border-white/5"><td className="py-2 font-mono text-[13px] text-white/78">{e.name}</td><td className="text-right tabular-nums">{Number(e.n).toLocaleString()}</td></tr>
              ))}
            </tbody>
          </table>
        </Panel>
        <Panel title="PostHog">
          {ph ? (
            <Bars data={ph.results.map((r) => ({ day: String(r[0]).slice(0, 10), value: Number(r[1]) }))} label="PostHog page views per day" />
          ) : (
            <div className="text-sm leading-relaxed text-white/56">
              <p>Add <code className="text-white/80">NEXT_PUBLIC_POSTHOG_KEY</code> to start sending events, then <code className="text-white/80">POSTHOG_PERSONAL_API_KEY</code> and <code className="text-white/80">POSTHOG_PROJECT_ID</code> in <code className="text-white/80">.env.local</code> to show PostHog numbers here.</p>
              <p className="mt-2">Sessions, recordings, retention and paths live in PostHog itself.</p>
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
