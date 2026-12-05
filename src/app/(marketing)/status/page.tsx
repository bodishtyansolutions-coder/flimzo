import { PageHero } from "@/components/page-hero";
import { CheckCircle2, AlertTriangle } from "@/components/icons";
import { statusData, STATUS_META } from "@/lib/status";

export const metadata = { title: "Platform status" };
export const dynamic = "force-dynamic";

export default async function Status() {
  const { components, incidents, bars, overall } = await statusData();
  const ok = overall === "operational";
  const active = incidents.filter((i) => i.status !== "resolved");
  return (
    <div className="px-page mx-auto max-w-4xl">
      <PageHero eyebrow="Status" title="Platform status" sub="Live health of streaming, payments, sign-in and support." />
      <div className="flex items-center gap-4 rounded-[20px] border p-6" style={{ borderColor: `${STATUS_META[overall].color}40`, background: `${STATUS_META[overall].color}12` }}>
        {ok ? <CheckCircle2 style={{ color: STATUS_META[overall].color }} /> : <AlertTriangle style={{ color: STATUS_META[overall].color }} />}
        <div>
          <p className="text-lg font-medium">{ok ? "All systems operational" : STATUS_META[overall].label}</p>
          <p className="text-sm text-white/50">Updated {new Date().toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}</p>
        </div>
      </div>

      {active.map((i) => (
        <div key={i.id} className="mt-4 rounded-[20px] border border-warn/30 bg-warn/5 p-6">
          <p className="font-medium">{i.title}</p>
          {i.updates.slice().reverse().map((u, k) => (
            <p key={k} className="mt-2 text-sm text-white/70"><span className="font-semibold capitalize text-white">{u.status}</span> · {u.body} <span className="text-white/40">({new Date(u.at).toLocaleString()})</span></p>
          ))}
        </div>
      ))}

      <div className="mt-8 divide-y divide-white/6 rounded-[20px] border border-white/8 bg-ink-2">
        {components.map((c) => (
          <div key={c.id} className="p-6">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="font-medium">{c.name}</p>
                <p className="text-xs text-white/45">{c.description}</p>
              </div>
              <span className="text-sm" style={{ color: STATUS_META[c.status]?.color }}>{STATUS_META[c.status]?.label}</span>
            </div>
            <div className="mt-4 flex h-8 gap-[2px]">
              {bars[c.id].row.map((d) => (
                <span key={d.day} title={`${d.day}${d.title ? ` · ${d.title}` : " · No incidents"}`} className="flex-1 rounded-[2px] opacity-80 transition hover:opacity-100" style={{ background: d.color }} />
              ))}
            </div>
            <div className="mt-2 flex justify-between text-xs text-white/40">
              <span>90 days ago</span>
              <span>{bars[c.id].uptime.toFixed(2)}% uptime</span>
              <span>Today</span>
            </div>
          </div>
        ))}
      </div>

      <h2 className="mt-12 text-xl font-medium">Past incidents</h2>
      <div className="mt-4 space-y-3">
        {incidents.filter((i) => i.status === "resolved").length === 0 && <p className="text-sm text-white/50">No incidents in the last 90 days.</p>}
        {incidents.filter((i) => i.status === "resolved").map((i) => (
          <div key={i.id} className="rounded-2xl border border-white/8 p-5">
            <p className="font-medium">{i.title}</p>
            <p className="mt-1 text-xs text-white/45">{i.createdAt.toLocaleDateString("en-US", { dateStyle: "medium" })} · resolved {i.resolvedAt?.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}</p>
            {i.updates.at(-1) && <p className="mt-2 text-sm text-white/65">{i.updates.at(-1)!.body}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}
