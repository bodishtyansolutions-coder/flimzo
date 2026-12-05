"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Field, Panel, inputCls } from "@/components/studio/ui";
import { addTaleRevenue, linkTaleSeries, offerTaleDeal, payTaleEarnings, resolveTaleReports, reviewTale, saveTaleSettings, setTaleVisibility, withdrawTaleDeal } from "@/lib/tale-actions";
import { money } from "@/lib/tales-meta";
import { cn } from "@/lib/utils";

type Res = { ok: true } | { ok: false; error: string };

function useAct() {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const router = useRouter();
  const run = (fn: () => Promise<Res>, okText = "Saved", after?: () => void) =>
    start(async () => {
      const r = await fn();
      setMsg(r.ok ? { ok: true, t: okText } : { ok: false, t: r.error });
      if (r.ok) {
        after?.();
        router.refresh();
      }
    });
  const Msg = () => (msg ? <span role="status" className={cn("text-sm", msg.ok ? "text-good" : "text-bad")}>{msg.t}</span> : null);
  return { pending, run, Msg };
}

export function ReviewPanel({ id, status, note: initial }: { id: string; status: string; note: string }) {
  const [note, setNote] = useState(initial);
  const a = useAct();
  return (
    <Panel title="Review" desc={status === "review" ? "Read it, check the flags, then decide. A note is required to ask for changes or decline, and the storyteller sees it." : "You can change the decision at any time."}>
      <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={1000} placeholder="Note to the storyteller" aria-label="Note to the storyteller" className={inputCls} />
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button disabled={a.pending} onClick={() => a.run(() => reviewTale(id, "approve", note), "Published")} className="btn btn-brand btn-sm">Publish</button>
        <button disabled={a.pending} onClick={() => a.run(() => reviewTale(id, "changes", note), "Sent back for changes")} className="btn btn-glass btn-sm">Ask for changes</button>
        <button disabled={a.pending} onClick={() => a.run(() => reviewTale(id, "reject", note), "Declined")} className="btn btn-glass btn-sm text-bad">Decline</button>
        <a.Msg />
      </div>
    </Panel>
  );
}

export function VisibilityButtons({ id, status, featured }: { id: string; status: string; featured: boolean }) {
  const a = useAct();
  return (
    <div className="flex flex-wrap items-center gap-2">
      {status === "hidden" ? (
        <button disabled={a.pending} onClick={() => a.run(() => setTaleVisibility(id, "restore"), "Restored")} className="btn btn-glass btn-sm">Restore</button>
      ) : ["published", "picked", "production", "released"].includes(status) ? (
        <button disabled={a.pending} onClick={() => a.run(() => setTaleVisibility(id, "hide"), "Hidden")} className="btn btn-glass btn-sm">Hide</button>
      ) : null}
      {["published", "picked", "production", "released"].includes(status) && (
        <button disabled={a.pending} onClick={() => a.run(() => setTaleVisibility(id, featured ? "unfeature" : "feature"), featured ? "Removed from staff picks" : "Added to staff picks")} className="btn btn-glass btn-sm">{featured ? "Remove staff pick" : "Make staff pick"}</button>
      )}
      <a.Msg />
    </div>
  );
}

export function ReportActions({ taleId, commentId }: { taleId: string; commentId?: number }) {
  const a = useAct();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button disabled={a.pending} onClick={() => a.run(() => resolveTaleReports(taleId, "upheld", commentId), commentId ? "Comment removed" : "Story hidden")} className="btn btn-glass btn-sm text-bad">{commentId ? "Remove comment" : "Hide story"}</button>
      <button disabled={a.pending} onClick={() => a.run(() => resolveTaleReports(taleId, "dismissed", commentId), "Dismissed")} className="btn btn-glass btn-sm">Dismiss</button>
      <a.Msg />
    </div>
  );
}

export function OfferForm({ taleId, defaults }: { taleId: string; defaults: { optionCents: number; sharePct: number; optionMonths: number; reversionMonths: number } }) {
  const [f, setF] = useState({ option: defaults.optionCents / 100, sharePct: defaults.sharePct, optionMonths: defaults.optionMonths, reversionMonths: defaults.reversionMonths, note: "" });
  const a = useAct();
  const num = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: Number(e.target.value) });
  return (
    <Panel title="Offer a series deal" desc="The storyteller gets an email and a notification, and signs in their profile. Everyone who voted for the story hears the good news.">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          a.run(() => offerTaleDeal(taleId, { optionCents: Math.round(f.option * 100), sharePct: f.sharePct, optionMonths: f.optionMonths, reversionMonths: f.reversionMonths, note: f.note }), "Offer sent");
        }}
        className="space-y-4"
      >
        <div className="grid gap-3 sm:grid-cols-4">
          <Field label="Revenue share" hint="%"><input type="number" min={0} max={50} step={0.5} value={f.sharePct} onChange={num("sharePct")} className={inputCls} /></Field>
          <Field label="Signing fee" hint="USD"><input type="number" min={0} step={50} value={f.option} onChange={num("option")} className={inputCls} /></Field>
          <Field label="Exclusive for" hint="months"><input type="number" min={1} max={60} value={f.optionMonths} onChange={num("optionMonths")} className={inputCls} /></Field>
          <Field label="Rights return after" hint="months"><input type="number" min={1} max={84} value={f.reversionMonths} onChange={num("reversionMonths")} className={inputCls} /></Field>
        </div>
        <Field label="Personal note"><textarea value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} rows={3} maxLength={2000} placeholder="Why we love this story, and what happens next" className={inputCls} /></Field>
        <div className="flex items-center gap-3">
          <button disabled={a.pending} className="btn btn-brand btn-sm">Send offer</button>
          <a.Msg />
        </div>
      </form>
    </Panel>
  );
}

export function WithdrawDeal({ dealId }: { dealId: string }) {
  const a = useAct();
  return (
    <span className="flex items-center gap-2">
      <button disabled={a.pending} onClick={() => a.run(() => withdrawTaleDeal(dealId), "Withdrawn")} className="text-sm text-white/50 hover:text-bad">Withdraw offer</button>
      <a.Msg />
    </span>
  );
}

export function SeriesLink({ taleId, current, options }: { taleId: string; current: string | null; options: { id: string; title: string }[] }) {
  const [v, setV] = useState(current ?? "");
  const a = useAct();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <select value={v} onChange={(e) => setV(e.target.value)} aria-label="Series" className={cn(inputCls, "w-auto min-w-64")}>
        <option value="">Not linked</option>
        {options.map((o) => <option key={o.id} value={o.id}>{o.title}</option>)}
      </select>
      <button disabled={a.pending} onClick={() => a.run(() => linkTaleSeries(taleId, v || null), v ? "Linked" : "Unlinked")} className="btn btn-glass btn-sm">Save</button>
      <a.Msg />
    </div>
  );
}

export function RevenueForm({ dealId, sharePct }: { dealId: string; sharePct: number }) {
  const lastMonth = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() - 1, 1)).toISOString().slice(0, 7);
  const [f, setF] = useState({ period: lastMonth, revenue: 0 });
  const a = useAct();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        a.run(() => addTaleRevenue(dealId, f.period, Math.round(f.revenue * 100)), "Added");
      }}
      className="flex flex-wrap items-end gap-3"
    >
      <Field label="Month"><input type="month" value={f.period} onChange={(e) => setF({ ...f, period: e.target.value })} className={inputCls} /></Field>
      <Field label="Series net revenue" hint="USD"><input type="number" min={0} step={0.01} value={f.revenue} onChange={(e) => setF({ ...f, revenue: Number(e.target.value) })} className={inputCls} /></Field>
      <p className="pb-3 text-sm text-white/50">Storyteller gets <b className="text-white">{money(Math.round(f.revenue * sharePct))}</b> ({sharePct}%)</p>
      <button disabled={a.pending || !f.revenue} className="btn btn-brand btn-sm mb-0.5">Add month</button>
      <a.Msg />
    </form>
  );
}

export function PayButton({ userId, amount }: { userId: string; amount: number }) {
  const [ref, setRef] = useState("");
  const a = useAct();
  return (
    <span className="flex items-center gap-2">
      <input value={ref} onChange={(e) => setRef(e.target.value)} placeholder="Transfer ID" aria-label="Transfer reference" className={cn(inputCls, "h-9 w-36 py-1 text-sm")} />
      <button disabled={a.pending || !ref.trim()} onClick={() => a.run(() => payTaleEarnings(userId, ref), "Marked paid")} className="btn btn-brand btn-sm h-9">Mark {money(amount)} paid</button>
      <a.Msg />
    </span>
  );
}

export function TaleSettingsForm({ s }: { s: { open: boolean; autoPublishTrusted: boolean; reportThreshold: number; optionCents: number; sharePct: number; optionMonths: number; reversionMonths: number; respondDays: number } }) {
  const [f, setF] = useState({ ...s, option: s.optionCents / 100 });
  const a = useAct();
  const num = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: Number(e.target.value) });
  const tog = (k: "open" | "autoPublishTrusted", l: string, d: string) => (
    <label className="flex cursor-pointer items-start gap-3">
      <input type="checkbox" checked={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.checked })} className="mt-1 size-4 accent-[#0057ff]" />
      <span><span className="block text-sm font-medium">{l}</span><span className="text-xs text-white/45">{d}</span></span>
    </label>
  );
  return (
    <Panel title="Settings" desc="Deal terms here are the defaults for new offers and what the public agreement shows. Signed deals keep their own terms.">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const { option, ...rest } = f;
          a.run(() => saveTaleSettings({ ...rest, optionCents: Math.round(option * 100) }));
        }}
        className="space-y-5"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          {tog("open", "Accept new stories", "Turn off to pause sharing. Reading, votes and comments keep working.")}
          {tog("autoPublishTrusted", "Publish trusted writers right away", "Writers with 2 public stories and nothing taken down skip review, unless a story gets flagged.")}
        </div>
        <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
          <Field label="Revenue share" hint="%"><input type="number" min={0} max={50} step={0.5} value={f.sharePct} onChange={num("sharePct")} className={inputCls} /></Field>
          <Field label="Signing fee" hint="USD"><input type="number" min={0} step={50} value={f.option} onChange={num("option")} className={inputCls} /></Field>
          <Field label="Exclusive for" hint="months"><input type="number" min={1} value={f.optionMonths} onChange={num("optionMonths")} className={inputCls} /></Field>
          <Field label="Rights return after" hint="months"><input type="number" min={1} value={f.reversionMonths} onChange={num("reversionMonths")} className={inputCls} /></Field>
          <Field label="Days to reply to an offer"><input type="number" min={1} value={f.respondDays} onChange={num("respondDays")} className={inputCls} /></Field>
          <Field label="Reports before auto-hide"><input type="number" min={1} value={f.reportThreshold} onChange={num("reportThreshold")} className={inputCls} /></Field>
        </div>
        <div className="flex items-center gap-3">
          <button disabled={a.pending} className="btn btn-brand btn-sm">Save settings</button>
          <a.Msg />
        </div>
      </form>
    </Panel>
  );
}
