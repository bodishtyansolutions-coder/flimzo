"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { setPlacement } from "@/lib/studio";
import { Panel, useFlash, Flash } from "./ui";
import { cn } from "@/lib/utils";

export function PlacementForm({ id, live, init, rows }: { id: string; live: boolean; init: { hero: boolean; heroSlot: number | null; top10Pin: number | null; boost: number; collections: string[] }; rows: { id: string; title: string; placement: string; visible: boolean }[] }) {
  const router = useRouter();
  const [p, setP] = useState(init);
  const [msg, setMsg] = useFlash();
  const [pending, start] = useTransition();
  return (
    <div className="space-y-5">
      {!live && <p className="rounded-[12px] border border-[#f5c451]/30 bg-[#f5c451]/10 px-4 py-3 text-sm text-[#f5c451]">This series isn&apos;t live yet. You can put it in rows now; hero and Top 10 open once it&apos;s live.</p>}
      <Panel title="Hero carousel" desc="The big slides at the top of the landing page and the home page. Change the order on the Placements page.">
        <label className="flex items-center justify-between gap-4">
          <span>
            <span className="block font-medium">Show in the hero</span>
            <span className="text-sm text-white/50">{init.heroSlot ? `Currently slide ${init.heroSlot}` : "Not in the hero"}</span>
          </span>
          <Switch on={p.hero} disabled={!live} onChange={(v) => setP({ ...p, hero: v })} label="Show in the hero" />
        </label>
      </Panel>
      <Panel title="Top 10 today" desc="Normally ranked by real viewing over the last 7 days. Pin a rank to force it.">
        <div className="flex flex-wrap gap-1.5">
          {[null, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
            <button key={String(n)} type="button" disabled={!live && n !== null} onClick={() => setP({ ...p, top10Pin: n })} className={cn("h-10 min-w-10 rounded-[10px] border px-3 text-sm font-semibold transition-colors disabled:opacity-30", p.top10Pin === n ? "border-accent bg-accent/15" : "border-white/10 hover:border-white/30")}>
              {n ?? "Auto"}
            </button>
          ))}
        </div>
      </Panel>
      <Panel title="Boost" desc="Pushes the series up in For You, Top picks and Popular for every viewer. 0 = organic only.">
        <div className="flex items-center gap-4">
          <input type="range" min={0} max={100} step={5} value={p.boost} onChange={(e) => setP({ ...p, boost: Number(e.target.value) })} className="w-full max-w-md accent-[#0057ff]" aria-label="Boost" />
          <span className="w-16 text-right font-mono text-lg font-semibold">{p.boost}</span>
        </div>
      </Panel>
      <Panel title="Rows" desc="Curated rows on the home page." action={<Link href="/admin/studio/placements" className="text-sm text-[#8fb3ff] hover:text-white">Manage rows</Link>}>
        {rows.length === 0 && <p className="text-sm text-white/40">No rows yet. Create one on the Placements page.</p>}
        <div className="grid gap-2 sm:grid-cols-2">
          {rows.map((r) => {
            const on = p.collections.includes(r.id);
            return (
              <button key={r.id} type="button" onClick={() => setP({ ...p, collections: on ? p.collections.filter((x) => x !== r.id) : [...p.collections, r.id] })} className={cn("flex items-center justify-between rounded-[12px] border px-4 py-3 text-left transition-colors", on ? "border-accent bg-accent/10" : "border-white/10 hover:border-white/25")}>
                <span>
                  <span className="block font-medium">{r.title}</span>
                  <span className="text-xs text-white/45">{r.placement === "both" ? "Everyone" : r.placement === "guests" ? "Visitors only" : "Members only"}{r.visible ? "" : " · hidden"}</span>
                </span>
                <span className={cn("grid size-5 place-items-center rounded-md border text-xs", on ? "border-accent bg-accent" : "border-white/25")}>{on ? "✓" : ""}</span>
              </button>
            );
          })}
        </div>
      </Panel>
      <div className="flex items-center justify-end gap-4">
        <Flash msg={msg} />
        <button
          disabled={pending || JSON.stringify(p) === JSON.stringify(init)}
          onClick={() =>
            start(async () => {
              const r = await setPlacement(id, { hero: p.hero, top10Pin: p.top10Pin, boost: p.boost, collections: p.collections });
              setMsg(r.ok ? { ok: true, t: "Placement saved. It's live on the home page." } : { ok: false, t: r.error });
              if (r.ok) router.refresh();
            })
          }
          className="btn btn-brand px-6"
        >
          {pending ? "Saving…" : "Save placement"}
        </button>
      </div>
    </div>
  );
}

export function Switch({ on, onChange, disabled, label }: { on: boolean; onChange: (v: boolean) => void; disabled?: boolean; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)} className={cn("relative h-[26px] w-[46px] shrink-0 rounded-full transition-colors disabled:opacity-40", on ? "bg-accent" : "bg-white/15")}>
      <span className={cn("absolute top-[3px] size-5 rounded-full bg-white transition-transform", on ? "translate-x-[23px]" : "translate-x-[3px]")} />
    </button>
  );
}
