"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Copy, Trash2, ChevronUp, ChevronDown, Pencil } from "@/components/icons";
import { createSeries, deleteCollection, deleteSeries, duplicateSeries, moveCollection, moveHero, saveCollection, setCollectionItems } from "@/lib/studio";
import { Panel, inputCls, useFlash, Flash } from "./ui";
import { cn } from "@/lib/utils";

export function NewSeriesButton() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [t, setT] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <>
      <button onClick={() => setOpen(true)} className="btn btn-brand btn-sm gap-1.5"><Plus size={16} /> New series</button>
      {open && (
        <form
          className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const r = await createSeries(t);
              if (r.ok) router.push(`/admin/studio/${r.id}`);
              else setErr(r.error);
            });
          }}
        >
          <div className="w-full max-w-md rounded-[18px] border border-white/10 bg-[#0b0b0d] p-6">
            <p className="eyebrow">Theater Suite</p>
            <p className="mt-2 text-2xl font-semibold tracking-[-0.03em]">Start a new series</p>
            <p className="mt-1 text-sm text-white/50">It starts as a draft. Nobody sees it until you release it.</p>
            <input autoFocus value={t} onChange={(e) => setT(e.target.value)} placeholder="Series title" aria-label="Series title" className={cn(inputCls, "mt-5")} required />
            {err && <p className="mt-2 text-sm text-[#ff8b8e]">{err}</p>}
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" onClick={() => setOpen(false)} className="btn btn-glass btn-sm">Cancel</button>
              <button disabled={pending || !t.trim()} className="btn btn-brand btn-sm px-5">{pending ? "Creating…" : "Create draft"}</button>
            </div>
          </div>
        </form>
      )}
    </>
  );
}

export function DangerZone({ id, title, status }: { id: string; title: string; status: string }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState("");
  const [msg, setMsg] = useFlash();
  const [pending, start] = useTransition();
  return (
    <div className="space-y-5">
      <Panel title="Duplicate" desc="Copies details, artwork and placement settings into a new draft. Episodes aren't copied.">
        <button disabled={pending} onClick={() => start(async () => { const r = await duplicateSeries(id); if (r.ok) router.push(`/admin/studio/${r.id}`); else setMsg({ ok: false, t: r.error }); })} className="btn btn-glass btn-sm gap-1.5"><Copy size={15} /> Duplicate as draft</button>
      </Panel>
      <Panel title="Take it down" desc={status === "archived" ? "This series is archived. Bring it back from the Release tab." : "To hide it without losing anything, set it to Archived in the Release tab. Stats, comments and purchases stay."}>
        <span />
      </Panel>
      <Panel title="Delete forever" desc="Removes the series, every episode, comments, likes, unlocks and watch history for it. People who paid coins for its episodes lose them. This can't be undone.">
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const r = await deleteSeries(id, confirm);
              if (r.ok) router.push("/admin/studio?deleted=1");
              else setMsg({ ok: false, t: r.error });
            });
          }}
        >
          <label className="block">
            <span className="text-sm text-white/60">Type <b className="text-white">{title}</b> to confirm</span>
            <input value={confirm} onChange={(e) => setConfirm(e.target.value)} aria-label="Confirm title" className={cn(inputCls, "mt-1.5 w-72")} autoComplete="off" />
          </label>
          <button disabled={pending || confirm.trim() !== title} className="btn h-[46px] gap-1.5 bg-[#e5484d] px-5 font-semibold text-white disabled:opacity-40"><Trash2 size={16} /> Delete series</button>
        </form>
        <div className="mt-3"><Flash msg={msg} /></div>
      </Panel>
    </div>
  );
}

type S = { id: string; title: string; poster: string; status: string };

export function HeroLineup({ items }: { items: { id: string; title: string; poster: string; backdrop: string }[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Panel title="Hero carousel" desc="The slides at the top of the landing and home pages, in this order. Add or remove a series from its Placement tab.">
      {items.length === 0 && <p className="text-sm text-white/40">Empty. The newest series are shown until you add some.</p>}
      <div className="space-y-2">
        {items.map((x, i) => (
          <div key={x.id} className="flex items-center gap-3 rounded-[12px] border border-white/8 bg-white/[0.02] p-2 pr-3">
            <span className="w-6 text-center font-mono text-sm text-white/50">{i + 1}</span>
            <div className="h-12 w-20 shrink-0 overflow-hidden rounded-lg bg-white/5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {x.backdrop && <img src={x.backdrop} alt="" className="size-full object-cover" />}
            </div>
            <a href={`/admin/studio/${x.id}?tab=placement`} className="min-w-0 flex-1 truncate font-medium hover:underline">{x.title}</a>
            <button disabled={pending || i === 0} onClick={() => start(async () => { await moveHero(x.id, -1); router.refresh(); })} aria-label={`Move ${x.title} up`} className="grid size-8 place-items-center rounded-lg text-white/60 hover:bg-white/5 disabled:opacity-20"><ChevronUp size={16} /></button>
            <button disabled={pending || i === items.length - 1} onClick={() => start(async () => { await moveHero(x.id, 1); router.refresh(); })} aria-label={`Move ${x.title} down`} className="grid size-8 place-items-center rounded-lg text-white/60 hover:bg-white/5 disabled:opacity-20"><ChevronDown size={16} /></button>
          </div>
        ))}
      </div>
    </Panel>
  );
}

export function RowsManager({ rows, all }: { rows: { id: string; title: string; placement: string; visible: boolean; items: string[] }[]; all: S[] }) {
  const router = useRouter();
  const [msg, setMsg] = useFlash();
  const [pending, start] = useTransition();
  const [editing, setEditing] = useState<string | null>(null);
  const byId = new Map(all.map((x) => [x.id, x]));
  return (
    <Panel
      title="Home rows"
      desc="Curated rows on the home page, shown between the automatic ones. Choose who sees each row."
      action={
        <button disabled={pending} onClick={() => start(async () => { const r = await saveCollection({ title: "New row", placement: "both", visible: false }); if (r.ok) { setEditing(r.id); router.refresh(); } })} className="btn btn-brand btn-sm gap-1.5">
          <Plus size={15} /> New row
        </button>
      }
    >
      <Flash msg={msg} />
      <div className="space-y-3">
        {rows.length === 0 && <p className="text-sm text-white/40">No rows yet.</p>}
        {rows.map((r, i) => (
          <div key={r.id} className="rounded-[14px] border border-white/8 bg-white/[0.02]">
            <div className="flex flex-wrap items-center gap-3 p-3">
              <div className="flex flex-col">
                <button disabled={pending || i === 0} onClick={() => start(async () => { await moveCollection(r.id, -1); router.refresh(); })} aria-label="Move row up" className="text-white/50 hover:text-white disabled:opacity-20"><ChevronUp size={15} /></button>
                <button disabled={pending || i === rows.length - 1} onClick={() => start(async () => { await moveCollection(r.id, 1); router.refresh(); })} aria-label="Move row down" className="text-white/50 hover:text-white disabled:opacity-20"><ChevronDown size={15} /></button>
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{r.title} {!r.visible && <span className="ml-1 rounded bg-white/10 px-1.5 py-px text-[11px] text-white/60">hidden</span>}</p>
                <p className="text-xs text-white/45">{r.items.length} titles · {r.placement === "both" ? "Everyone" : r.placement === "guests" ? "Visitors only" : "Members only"}</p>
              </div>
              <button onClick={() => setEditing(editing === r.id ? null : r.id)} className="btn btn-glass btn-sm h-8 gap-1 text-xs"><Pencil size={13} /> Edit</button>
              <button disabled={pending} onClick={() => { if (confirm(`Delete the row "${r.title}"? The series themselves stay.`)) start(async () => { await deleteCollection(r.id); router.refresh(); }); }} className="grid size-8 place-items-center rounded-lg text-white/50 hover:bg-white/5 hover:text-[#ff8b8e]" aria-label={`Delete row ${r.title}`}><Trash2 size={15} /></button>
            </div>
            {editing === r.id && <RowEditor r={r} all={all} byId={byId} onDone={(m) => { setMsg(m); if (m.ok) { setEditing(null); router.refresh(); } }} />}
          </div>
        ))}
      </div>
    </Panel>
  );
}

function RowEditor({ r, all, byId, onDone }: { r: { id: string; title: string; placement: string; visible: boolean; items: string[] }; all: S[]; byId: Map<string, S>; onDone: (m: { ok: boolean; t: string }) => void }) {
  const [v, setV] = useState({ title: r.title, placement: r.placement, visible: r.visible, items: r.items });
  const [q, setQ] = useState("");
  const [pending, start] = useTransition();
  const pick = all.filter((x) => !v.items.includes(x.id) && x.title.toLowerCase().includes(q.toLowerCase())).slice(0, 8);
  const move = (i: number, d: number) => setV((s) => { const it = [...s.items]; const j = i + d; if (j < 0 || j >= it.length) return s; [it[i], it[j]] = [it[j], it[i]]; return { ...s, items: it }; });
  return (
    <div className="border-t border-white/8 p-4">
      <div className="grid gap-3 sm:grid-cols-[1fr_180px_auto] sm:items-end">
        <label className="block"><span className="text-sm text-white/60">Row title</span><input value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} aria-label="Row title" className={cn(inputCls, "mt-1.5")} /></label>
        <label className="block"><span className="text-sm text-white/60">Who sees it</span>
          <select value={v.placement} onChange={(e) => setV({ ...v, placement: e.target.value })} className={cn(inputCls, "mt-1.5")}>
            <option value="both" className="bg-black">Everyone</option>
            <option value="guests" className="bg-black">Visitors only</option>
            <option value="members" className="bg-black">Members only</option>
          </select>
        </label>
        <label className="flex h-[46px] items-center gap-2 text-sm"><input type="checkbox" checked={v.visible} onChange={(e) => setV({ ...v, visible: e.target.checked })} className="size-4 accent-[#0057ff]" /> Visible</label>
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div>
          <p className="text-sm text-white/60">In this row ({v.items.length})</p>
          <div className="mt-2 space-y-1.5">
            {v.items.map((id, i) => (
              <div key={id} className="flex items-center gap-2 rounded-lg bg-white/[0.04] px-2 py-1.5 text-sm">
                <span className="w-5 text-center text-xs text-white/40">{i + 1}</span>
                <span className="min-w-0 flex-1 truncate">{byId.get(id)?.title ?? "Removed series"}</span>
                <button onClick={() => move(i, -1)} aria-label="Up" className="text-white/50 hover:text-white"><ChevronUp size={14} /></button>
                <button onClick={() => move(i, 1)} aria-label="Down" className="text-white/50 hover:text-white"><ChevronDown size={14} /></button>
                <button onClick={() => setV({ ...v, items: v.items.filter((x) => x !== id) })} aria-label="Remove" className="px-1 text-white/50 hover:text-[#ff8b8e]">×</button>
              </div>
            ))}
          </div>
        </div>
        <div>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a series to add" aria-label="Find a series" className={inputCls} />
          <div className="mt-2 space-y-1.5">
            {pick.map((x) => (
              <button key={x.id} onClick={() => setV({ ...v, items: [...v.items, x.id] })} className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-sm hover:bg-white/[0.05]">
                <span className="truncate">{x.title}</span>
                <span className="text-xs text-white/40">{x.status === "published" ? "+ add" : `${x.status} · + add`}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="mt-4 flex justify-end">
        <button
          disabled={pending}
          onClick={() =>
            start(async () => {
              const a = await saveCollection({ id: r.id, title: v.title, placement: v.placement, visible: v.visible });
              if (!a.ok) return onDone({ ok: false, t: a.error });
              const b = await setCollectionItems(r.id, v.items);
              onDone(b.ok ? { ok: true, t: "Row saved." } : { ok: false, t: b.error });
            })
          }
          className="btn btn-brand btn-sm px-5"
        >
          {pending ? "Saving…" : "Save row"}
        </button>
      </div>
    </div>
  );
}
