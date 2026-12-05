"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "@/components/icons";
import { saveDetails, type SeriesDetails } from "@/lib/studio";
import { Panel, Field, Chips, inputCls, useFlash, Flash } from "./ui";

const GENRES = ["Romance", "Drama", "Revenge", "Thriller", "Fantasy", "Billionaire", "Werewolf", "Mafia", "Comedy", "Mystery", "Sci-Fi", "Action", "Medical", "Historical", "Family", "Teen"];
const TAGS = ["CEO", "Enemies to lovers", "Secret identity", "Second chance", "Forbidden love", "Hidden heir", "Contract marriage", "Betrayal", "Underdog", "Slow burn"];

export function DetailsForm({ id, init }: { id: string; init: SeriesDetails }) {
  const router = useRouter();
  const [d, setD] = useState(init);
  const [msg, setMsg] = useFlash();
  const [pending, start] = useTransition();
  const set = <K extends keyof SeriesDetails>(k: K, v: SeriesDetails[K]) => setD((x) => ({ ...x, [k]: v }));
  const dirty = JSON.stringify(d) !== JSON.stringify(init);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await saveDetails(id, d);
          setMsg(r.ok ? { ok: true, t: "Saved. The platform shows the changes now." } : { ok: false, t: r.error });
          if (r.ok) router.refresh();
        });
      }}
      className="space-y-5"
    >
      <Panel title="Title and story">
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Title"><input value={d.title} onChange={(e) => set("title", e.target.value)} className={inputCls} maxLength={120} required /></Field>
          <Field label="Web address" hint={`/series/${d.slug || "…"}`}><input value={d.slug} onChange={(e) => set("slug", e.target.value)} className={inputCls} placeholder="from the title" /></Field>
          <Field label="Tagline" hint={`${d.tagline.length}/160`} className="md:col-span-2"><input value={d.tagline} onChange={(e) => set("tagline", e.target.value)} className={inputCls} maxLength={160} placeholder="One line that hooks people" /></Field>
          <Field label="Synopsis" hint={`${d.synopsis.length}/3000`} className="md:col-span-2"><textarea value={d.synopsis} onChange={(e) => set("synopsis", e.target.value)} rows={5} className={inputCls} maxLength={3000} /></Field>
        </div>
      </Panel>

      <Panel title="Genres and tags" desc="Genres build the genre rows and filters. Tags show on cards and help search.">
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Genres" hint="up to 6"><Chips value={d.genres} onChange={(v) => set("genres", v.slice(0, 6))} placeholder="Type and press Enter" suggestions={GENRES} /></Field>
          <Field label="Tags" hint="up to 10"><Chips value={d.tags} onChange={(v) => set("tags", v.slice(0, 10))} placeholder="Type and press Enter" suggestions={TAGS} /></Field>
        </div>
      </Panel>

      <Panel title="Cast" action={<button type="button" onClick={() => set("cast", [...d.cast, { name: "", role: "" }])} className="btn btn-glass btn-sm gap-1.5"><Plus size={15} /> Add person</button>}>
        {d.cast.length === 0 && <p className="text-sm text-white/40">No cast yet.</p>}
        <div className="space-y-2">
          {d.cast.map((c, i) => (
            <div key={i} className="grid grid-cols-[1fr_1fr_auto] gap-2">
              <input value={c.name} onChange={(e) => set("cast", d.cast.map((x, k) => (k === i ? { ...x, name: e.target.value } : x)))} placeholder="Actor name" className={inputCls} aria-label="Actor name" />
              <input value={c.role} onChange={(e) => set("cast", d.cast.map((x, k) => (k === i ? { ...x, role: e.target.value } : x)))} placeholder="Character" className={inputCls} aria-label="Character" />
              <button type="button" aria-label="Remove person" onClick={() => set("cast", d.cast.filter((_, k) => k !== i))} className="grid size-11 place-items-center rounded-[10px] text-white/50 hover:bg-white/5 hover:text-[#ff8b8e]"><Trash2 size={16} /></button>
            </div>
          ))}
        </div>
      </Panel>

      <Panel title="Rules and look">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Age rating">
            <select value={d.maturity} onChange={(e) => set("maturity", e.target.value)} className={inputCls}>
              {["7+", "13+", "16+", "18+"].map((m) => <option key={m} className="bg-black">{m}</option>)}
            </select>
          </Field>
          <Field label="Language"><input value={d.language} onChange={(e) => set("language", e.target.value)} className={inputCls} /></Field>
          <Field label="Accent color" hint="glows behind the art">
            <div className="flex gap-2">
              <input type="color" value={d.accent} onChange={(e) => set("accent", e.target.value)} className="h-[46px] w-14 cursor-pointer rounded-[10px] border border-white/10 bg-transparent" />
              <input value={d.accent} onChange={(e) => set("accent", e.target.value)} className={inputCls} />
            </div>
          </Field>
          <Field label="Free episodes" hint="before coins or the Pass"><input type="number" min={0} max={100} value={d.freeEpisodes} onChange={(e) => set("freeEpisodes", Number(e.target.value))} className={inputCls} /></Field>
          <Field label="Coins per locked episode"><input type="number" min={0} max={10000} value={d.coinPrice} onChange={(e) => set("coinPrice", Number(e.target.value))} className={inputCls} /></Field>
        </div>
      </Panel>

      <Panel title="Search and sharing" desc="What Google and link previews show. Leave empty to use the title and tagline.">
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="SEO title" hint={`${d.seoTitle.length}/60`}><input value={d.seoTitle} onChange={(e) => set("seoTitle", e.target.value)} className={inputCls} maxLength={70} placeholder={d.title} /></Field>
          <Field label="SEO description" hint={`${d.seoDescription.length}/160`}><input value={d.seoDescription} onChange={(e) => set("seoDescription", e.target.value)} className={inputCls} maxLength={170} placeholder={d.tagline} /></Field>
        </div>
      </Panel>

      <div className="sticky bottom-4 z-10 flex items-center justify-end gap-4 rounded-[14px] border border-white/10 bg-black/80 p-3 backdrop-blur-xl">
        <Flash msg={msg} />
        <button type="button" disabled={!dirty || pending} onClick={() => setD(init)} className="btn btn-glass btn-sm">Discard</button>
        <button disabled={!dirty || pending} className="btn btn-brand btn-sm px-6">{pending ? "Saving…" : "Save changes"}</button>
      </div>
    </form>
  );
}
