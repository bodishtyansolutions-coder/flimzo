"use client";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Upload, Plus, Trash2, Pencil, Calendar, ListNumbers, Loader2, Play } from "@/components/icons";
import { addEpisodes, deleteEpisodes, renumberEpisodes, scheduleDrip, updateEpisode, type EpisodeInput } from "@/lib/studio";
import { uploadFile, videoDuration } from "./upload";
import { AssetField } from "./asset-field";
import { Panel, Field, inputCls, useFlash, Flash } from "./ui";
import { cn, formatDuration } from "@/lib/utils";

export type Ep = { id: string; number: number; title: string; durationSec: number; videoUrl: string; thumbnail: string | null; synopsis: string; subtitleUrl: string | null; status: string; releaseAt: string | null; views: number };
const local = (iso: string | null) => (iso ? new Date(+new Date(iso) - new Date(iso).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : "");

export function EpisodesManager({ seriesId, slug, episodes, freeEpisodes }: { seriesId: string; slug: string; episodes: Ep[]; freeEpisodes: number }) {
  const router = useRouter();
  const [msg, setMsg] = useFlash();
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [edit, setEdit] = useState<string | null>(null);
  const [queue, setQueue] = useState<{ name: string; p: number; done?: boolean; err?: string }[]>([]);
  const [pending, start] = useTransition();
  const files = useRef<HTMLInputElement>(null);
  const now = Date.now();

  const bulk = async (list: FileList | null) => {
    if (!list?.length) return;
    const arr = [...list].filter((f) => f.type.startsWith("video/")).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    if (!arr.length) return setMsg({ ok: false, t: "Pick video files (MP4, MOV, WebM)." });
    setQueue(arr.map((f) => ({ name: f.name, p: 0 })));
    const made: EpisodeInput[] = [];
    for (let i = 0; i < arr.length; i++) {
      const f = arr[i];
      try {
        const dur = await videoDuration(f);
        const url = await uploadFile(f, "video", (p) => setQueue((q) => q.map((x, k) => (k === i ? { ...x, p } : x))));
        made.push({ title: f.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").replace(/^\d+\s*/, "").trim(), videoUrl: url, durationSec: dur, status: "published" });
        setQueue((q) => q.map((x, k) => (k === i ? { ...x, p: 1, done: true } : x)));
      } catch (e) {
        setQueue((q) => q.map((x, k) => (k === i ? { ...x, err: (e as Error).message } : x)));
      }
    }
    if (made.length) {
      const r = await addEpisodes(seriesId, made);
      setMsg(r.ok ? { ok: true, t: `Added ${r.added} episodes.` } : { ok: false, t: r.error });
      router.refresh();
    }
    setTimeout(() => setQueue([]), 2500);
  };

  return (
    <div className="space-y-5">
      <Panel
        title={`Episodes · ${episodes.length}`}
        desc={`Episodes 1 to ${freeEpisodes} are free. Drop many videos at once: they're added in file-name order with their real length.`}
        action={
          <div className="flex flex-wrap gap-2">
            <button onClick={() => files.current?.click()} className="btn btn-brand btn-sm gap-1.5"><Upload size={15} /> Upload videos</button>
            <AddByLink seriesId={seriesId} next={(episodes.at(-1)?.number ?? 0) + 1} onDone={(t) => { setMsg(t); router.refresh(); }} />
          </div>
        }
      >
        <input ref={files} type="file" accept="video/*" multiple className="hidden" onChange={(e) => { bulk(e.target.files); e.target.value = ""; }} />
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            bulk(e.dataTransfer.files);
          }}
          className="rounded-[14px] border border-dashed border-white/12 p-4 text-center text-sm text-white/45"
        >
          Drag episode videos here
        </div>
        {queue.length > 0 && (
          <div className="mt-4 space-y-2">
            {queue.map((q, i) => (
              <div key={i} className="flex items-center gap-3 text-sm">
                <span className="w-56 truncate text-white/70">{q.name}</span>
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10"><div className={cn("h-full transition-[width]", q.err ? "bg-[#e5484d]" : "bg-accent")} style={{ width: `${Math.round(q.p * 100)}%` }} /></div>
                <span className="w-24 text-right text-xs text-white/50">{q.err ? "failed" : q.done ? "done" : `${Math.round(q.p * 100)}%`}</span>
              </div>
            ))}
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center gap-2 border-b border-white/8 pb-3 text-sm">
          <label className="flex items-center gap-2 text-white/60">
            <input type="checkbox" className="size-4 accent-[#0057ff]" checked={sel.size > 0 && sel.size === episodes.length} onChange={(e) => setSel(e.target.checked ? new Set(episodes.map((x) => x.id)) : new Set())} aria-label="Select all" />
            {sel.size ? `${sel.size} selected` : "Select"}
          </label>
          {sel.size > 0 && (
            <>
              <button disabled={pending} onClick={() => start(async () => { for (const id of sel) await updateEpisode(id, { status: "published" }); setSel(new Set()); router.refresh(); })} className="btn btn-glass btn-sm h-8 text-xs">Publish</button>
              <button disabled={pending} onClick={() => start(async () => { for (const id of sel) await updateEpisode(id, { status: "draft" }); setSel(new Set()); router.refresh(); })} className="btn btn-glass btn-sm h-8 text-xs">Unpublish</button>
              <button
                disabled={pending}
                onClick={() => {
                  if (!confirm(`Delete ${sel.size} episode(s)? Viewers lose access and their progress on them.`)) return;
                  start(async () => {
                    const r = await deleteEpisodes([...sel]);
                    setMsg(r.ok ? { ok: true, t: "Deleted." } : { ok: false, t: r.error });
                    setSel(new Set());
                    router.refresh();
                  });
                }}
                className="btn btn-sm h-8 gap-1 bg-white/[0.05] text-xs text-[#ff8b8e]"
              >
                <Trash2 size={13} /> Delete
              </button>
            </>
          )}
          <span className="ml-auto" />
          <button disabled={pending} onClick={() => start(async () => { await renumberEpisodes(seriesId); router.refresh(); setMsg({ ok: true, t: "Renumbered 1 to " + episodes.length }); })} className="btn btn-glass btn-sm h-8 gap-1 text-xs"><ListNumbers size={14} /> Fix numbering</button>
          <Flash msg={msg} />
        </div>

        {episodes.length === 0 && <p className="py-10 text-center text-sm text-white/40">No episodes yet. Upload videos to start.</p>}
        <div className="divide-y divide-white/[0.06]">
          {episodes.map((e) => {
            const future = e.releaseAt && +new Date(e.releaseAt) > now;
            const state = e.status === "draft" ? ["Draft", "bg-white/10 text-white/60"] : future ? [`Out ${new Date(e.releaseAt!).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`, "bg-[#f5c451]/15 text-[#f5c451]"] : ["Live", "bg-good/15 text-good"];
            return (
              <div key={e.id}>
                <div className="flex items-center gap-3 py-2.5">
                  <input type="checkbox" className="size-4 accent-[#0057ff]" checked={sel.has(e.id)} onChange={(x) => setSel((s) => { const n = new Set(s); if (x.target.checked) n.add(e.id); else n.delete(e.id); return n; })} aria-label={`Select episode ${e.number}`} />
                  <span className="w-9 text-right font-mono text-sm text-white/50">{e.number}</span>
                  <div className="relative h-12 w-[27px] shrink-0 overflow-hidden rounded bg-white/5">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {e.thumbnail && <img src={e.thumbnail} alt="" className="size-full object-cover" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-medium">{e.title}</p>
                    <p className="text-xs text-white/45">{formatDuration(e.durationSec)} · {e.views.toLocaleString()} plays{e.number <= freeEpisodes ? " · free" : ""}</p>
                  </div>
                  <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", state[1])}>{state[0]}</span>
                  <a href={`/watch/${slug}/${e.number}`} target="_blank" className="grid size-8 place-items-center rounded-lg text-white/50 hover:bg-white/5 hover:text-white" aria-label={`Watch episode ${e.number}`}><Play size={15} /></a>
                  <button onClick={() => setEdit(edit === e.id ? null : e.id)} className="grid size-8 place-items-center rounded-lg text-white/50 hover:bg-white/5 hover:text-white" aria-label={`Edit episode ${e.number}`}><Pencil size={15} /></button>
                </div>
                {edit === e.id && <EditEpisode e={e} onDone={(t) => { setMsg(t); if (t.ok) { setEdit(null); router.refresh(); } }} />}
              </div>
            );
          })}
        </div>
      </Panel>
      <Drip seriesId={seriesId} max={episodes.at(-1)?.number ?? 1} onDone={(t) => { setMsg(t); router.refresh(); }} />
    </div>
  );
}

function AddByLink({ seriesId, next, onDone }: { seriesId: string; next: number; onDone: (m: { ok: boolean; t: string }) => void }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  if (!open) return <button onClick={() => setOpen(true)} className="btn btn-glass btn-sm gap-1.5"><Plus size={15} /> Add by link</button>;
  return (
    <form
      className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm"
      onSubmit={(ev) => {
        ev.preventDefault();
        const f = new FormData(ev.currentTarget);
        start(async () => {
          const r = await addEpisodes(seriesId, [{ number: Number(f.get("number")) || undefined, title: String(f.get("title")), videoUrl: String(f.get("videoUrl")), durationSec: Number(f.get("dur")) || 90, status: f.get("draft") ? "draft" : "published", releaseAt: f.get("at") ? new Date(String(f.get("at"))).toISOString() : null }]);
          onDone(r.ok ? { ok: true, t: "Episode added." } : { ok: false, t: r.error });
          if (r.ok) setOpen(false);
        });
      }}
    >
      <div className="w-full max-w-lg rounded-[18px] border border-white/10 bg-[#0b0b0d] p-6">
        <p className="text-lg font-semibold">Add an episode by link</p>
        <div className="mt-5 grid grid-cols-[90px_1fr] gap-3">
          <Field label="Number"><input name="number" type="number" defaultValue={next} className={inputCls} /></Field>
          <Field label="Title"><input name="title" placeholder={`Episode ${next}`} className={inputCls} /></Field>
        </div>
        <Field label="Video URL" hint="MP4 or HLS .m3u8" className="mt-3"><input name="videoUrl" required placeholder="https://" className={inputCls} /></Field>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <Field label="Length (seconds)"><input name="dur" type="number" defaultValue={90} className={inputCls} /></Field>
          <Field label="Release at" hint="optional"><input name="at" type="datetime-local" className={cn(inputCls, "[color-scheme:dark]")} /></Field>
        </div>
        <label className="mt-4 flex items-center gap-2 text-sm text-white/70"><input type="checkbox" name="draft" className="size-4 accent-[#0057ff]" /> Save as draft</label>
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" onClick={() => setOpen(false)} className="btn btn-glass btn-sm">Cancel</button>
          <button disabled={pending} className="btn btn-brand btn-sm px-5">{pending ? <Loader2 size={15} className="animate-spin" /> : "Add episode"}</button>
        </div>
      </div>
    </form>
  );
}

function EditEpisode({ e, onDone }: { e: Ep; onDone: (m: { ok: boolean; t: string }) => void }) {
  const [v, setV] = useState({ number: e.number, title: e.title, durationSec: e.durationSec, synopsis: e.synopsis, videoUrl: e.videoUrl, thumbnail: e.thumbnail ?? "", subtitleUrl: e.subtitleUrl ?? "", status: e.status as "draft" | "published", releaseAt: local(e.releaseAt) });
  const [pending, start] = useTransition();
  return (
    <div className="mb-3 rounded-[14px] border border-white/10 bg-white/[0.02] p-4">
      <div className="grid gap-4 lg:grid-cols-[1fr_200px_140px]">
        <div className="grid gap-3 sm:grid-cols-[90px_1fr_120px]">
          <Field label="Number"><input type="number" value={v.number} onChange={(x) => setV({ ...v, number: Number(x.target.value) })} className={inputCls} /></Field>
          <Field label="Title"><input value={v.title} onChange={(x) => setV({ ...v, title: x.target.value })} className={inputCls} /></Field>
          <Field label="Seconds"><input type="number" value={v.durationSec} onChange={(x) => setV({ ...v, durationSec: Number(x.target.value) })} className={inputCls} /></Field>
          <Field label="Description" className="sm:col-span-3"><textarea rows={2} value={v.synopsis} onChange={(x) => setV({ ...v, synopsis: x.target.value })} className={inputCls} /></Field>
          <Field label="Status">
            <select value={v.status} onChange={(x) => setV({ ...v, status: x.target.value as "draft" | "published" })} className={inputCls}>
              <option value="published" className="bg-black">Published</option>
              <option value="draft" className="bg-black">Draft</option>
            </select>
          </Field>
          <Field label="Release at" hint="empty = now" className="sm:col-span-2"><input type="datetime-local" value={v.releaseAt} onChange={(x) => setV({ ...v, releaseAt: x.target.value })} className={cn(inputCls, "[color-scheme:dark]")} /></Field>
          <Field label="Subtitles (.vtt)" className="sm:col-span-3">
            <div className="flex gap-2">
              <input value={v.subtitleUrl} onChange={(x) => setV({ ...v, subtitleUrl: x.target.value })} placeholder="https:// or upload" className={inputCls} />
              <label className="btn btn-glass btn-sm h-[46px] cursor-pointer">
                Upload
                <input type="file" accept=".vtt,text/vtt" className="hidden" onChange={async (x) => { const f = x.target.files?.[0]; if (f) setV({ ...v, subtitleUrl: await uploadFile(f, "subtitle") }); }} />
              </label>
            </div>
          </Field>
        </div>
        <AssetField label="Video" hint="" kind="video" value={v.videoUrl} aspect="9/16" accept="video/*" onChange={async (url) => { if (url) setV((s) => ({ ...s, videoUrl: url })); }} />
        <AssetField label="Thumbnail" hint="9:16" kind="thumbnail" value={v.thumbnail} aspect="9/16" accept="image/*" onChange={async (url) => setV((s) => ({ ...s, thumbnail: url }))} />
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <button
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await updateEpisode(e.id, { ...v, releaseAt: v.releaseAt ? new Date(v.releaseAt).toISOString() : null });
              onDone(r.ok ? { ok: true, t: `Episode ${v.number} saved.` } : { ok: false, t: r.error });
            })
          }
          className="btn btn-brand btn-sm px-5"
        >
          {pending ? "Saving…" : "Save episode"}
        </button>
      </div>
    </div>
  );
}

function Drip({ seriesId, max, onDone }: { seriesId: string; max: number; onDone: (m: { ok: boolean; t: string }) => void }) {
  const [from, setFrom] = useState(Math.min(max, 7));
  const [startAt, setStartAt] = useState("");
  const [per, setPer] = useState(3);
  const [pending, start] = useTransition();
  return (
    <Panel title="Drip release" desc="Keep people coming back: release the rest of the season a few episodes a day. Everyone with the series saved gets notified on each drop.">
      <div className="flex flex-wrap items-end gap-3">
        <Field label="From episode"><input type="number" min={1} max={max} value={from} onChange={(e) => setFrom(Number(e.target.value))} className={cn(inputCls, "w-28")} /></Field>
        <Field label="First drop"><input type="datetime-local" value={startAt} onChange={(e) => setStartAt(e.target.value)} className={cn(inputCls, "[color-scheme:dark]")} /></Field>
        <Field label="Episodes per day"><input type="number" min={1} max={50} value={per} onChange={(e) => setPer(Number(e.target.value))} className={cn(inputCls, "w-28")} /></Field>
        <button
          disabled={pending || !startAt}
          onClick={() =>
            start(async () => {
              const r = await scheduleDrip(seriesId, from, new Date(startAt).toISOString(), per);
              onDone(r.ok ? { ok: true, t: `Scheduled ${r.scheduled} episodes.` } : { ok: false, t: r.error });
            })
          }
          className="btn btn-brand h-[46px] gap-1.5 px-5"
        >
          <Calendar size={16} /> Schedule
        </button>
      </div>
    </Panel>
  );
}
