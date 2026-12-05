/** Single-series daily bar chart with per-bar hover tooltips. Server-renderable. */
export function Bars({ data, format = (n: number) => n.toLocaleString(), height = 140, label }: { data: { day: string; value: number }[]; format?: (n: number) => string; height?: number; label: string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const total = data.reduce((a, d) => a + d.value, 0);
  return (
    <figure>
      <figcaption className="sr-only">{label}</figcaption>
      <div className="relative" style={{ height }}>
        {[0.5, 1].map((g) => (
          <div key={g} className="absolute inset-x-0 border-t border-white/6" style={{ bottom: `${g * 100}%` }}>
            <span className="absolute -top-2.5 right-0 bg-ink-2 pl-1 text-[10px] tabular-nums text-white/40">{format(Math.round(max * g))}</span>
          </div>
        ))}
        <div className="absolute inset-0 flex items-end gap-[2px] pr-10">
          {data.map((d) => (
            <div key={d.day} className="group relative flex h-full flex-1 items-end">
              <div className="w-full rounded-t-[4px] bg-accent transition-opacity group-hover:opacity-80" style={{ height: `${(d.value / max) * 100}%`, minHeight: d.value ? 2 : 0 }} />
              <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-ink-4 px-2 py-1 text-xs group-hover:block">
                <span className="text-white/56">{new Date(d.day + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span> <span className="font-semibold tabular-nums">{format(d.value)}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="mt-2 flex justify-between pr-10 text-[10px] text-white/40">
        <span>{data[0] && new Date(data[0].day + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span>
        <span>Total {format(total)}</span>
        <span>Today</span>
      </div>
      <details className="mt-2 text-xs text-white/45">
        <summary className="cursor-pointer select-none">Show table</summary>
        <table className="mt-2 w-full tabular-nums">
          <tbody>
            {data.map((d) => (
              <tr key={d.day} className="border-t border-white/5"><td className="py-0.5">{d.day}</td><td className="text-right">{format(d.value)}</td></tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

/** Horizontal bars for ranked lists and funnels. */
export function HBars({ rows, format = (n: number) => n.toLocaleString() }: { rows: { label: string; value: number; note?: string }[]; format?: (n: number) => string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="space-y-2.5">
      {rows.map((r) => (
        <div key={r.label}>
          <div className="flex justify-between text-sm">
            <span className="truncate">{r.label}</span>
            <span className="shrink-0 tabular-nums text-white/78">{format(r.value)}{r.note && <span className="ml-2 text-white/45">{r.note}</span>}</span>
          </div>
          <div className="mt-1 h-2 rounded-full bg-white/6">
            <div className="h-full rounded-full bg-accent" style={{ width: `${(r.value / max) * 100}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function Kpi({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-[14px] bg-ink-3 p-5">
      <p className="text-sm text-white/56">{label}</p>
      <p className="mt-2 text-[2rem] font-semibold leading-none tracking-[-0.03em] tabular-nums">{value}</p>
      {sub && <p className="mt-2 text-xs text-white/45">{sub}</p>}
    </div>
  );
}

export function Panel({ title, children, action, className = "" }: { title: string; children: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-[14px] bg-ink-3 p-5 ${className}`}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-[15px] font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}
