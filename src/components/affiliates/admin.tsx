"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { editAffiliate, recordPayout, releaseHeld, reviewAffiliate, saveAffiliateSettings, setAffiliateStatus, simulateReferredPayment, voidCommission } from "@/lib/affiliate-actions";
import { Field, Panel, inputCls } from "@/components/studio/ui";
import { cn } from "@/lib/utils";

type Res = { ok: true } | { ok: false; error: string };

function useAct() {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const router = useRouter();
  const run = (fn: () => Promise<Res>, okText = "Saved") =>
    start(async () => {
      const r = await fn();
      setMsg(r.ok ? { ok: true, t: okText } : { ok: false, t: r.error });
      if (r.ok) router.refresh();
    });
  const Msg = () => (msg ? <span className={cn("text-sm", msg.ok ? "text-good" : "text-bad")}>{msg.t}</span> : null);
  return { pending, run, Msg };
}

export function SettingsForm({ s }: { s: { open: boolean; rate: number; cookieDays: number; holdDays: number; minPayoutCents: number; trialDays: number } }) {
  const [f, setF] = useState({ ...s, minPayout: s.minPayoutCents / 100 });
  const a = useAct();
  const num = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: Number(e.target.value) });
  return (
    <Panel title="Program settings" desc="Changes apply to new commissions and new visitors. Existing commissions keep their rate.">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          a.run(() => saveAffiliateSettings({ ...f, minPayoutCents: Math.round(f.minPayout * 100) }));
        }}
        className="space-y-4"
      >
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Commission" hint="% of each payment"><input type="number" className={inputCls} value={f.rate} onChange={num("rate")} min={1} max={90} /></Field>
          <Field label="Free trial for fans" hint="days"><input type="number" className={inputCls} value={f.trialDays} onChange={num("trialDays")} min={0} max={90} /></Field>
          <Field label="Link remembered for" hint="days"><input type="number" className={inputCls} value={f.cookieDays} onChange={num("cookieDays")} min={1} max={365} /></Field>
          <Field label="Refund window" hint="days before payable"><input type="number" className={inputCls} value={f.holdDays} onChange={num("holdDays")} min={0} max={120} /></Field>
          <Field label="Minimum payout" hint="USD"><input type="number" className={inputCls} value={f.minPayout} onChange={num("minPayout")} min={0} step={1} /></Field>
          <Field label="Applications">
            <button type="button" role="switch" aria-checked={f.open} aria-label="Accept applications" onClick={() => setF({ ...f, open: !f.open })} className={cn("flex h-[46px] w-full items-center justify-between rounded-[10px] border border-white/10 px-3.5 text-[15px]", f.open ? "bg-accent/15" : "bg-white/[0.03]")}>
              {f.open ? "Open" : "Closed"}
              <span className={cn("h-6 w-11 rounded-full p-0.5 transition", f.open ? "bg-accent" : "bg-white/15")}><span className={cn("block size-5 rounded-full bg-white transition", f.open && "translate-x-5")} /></span>
            </button>
          </Field>
        </div>
        <div className="flex items-center gap-3">
          <button disabled={a.pending} className="btn btn-primary btn-sm">{a.pending ? "Saving…" : "Save settings"}</button>
          <a.Msg />
        </div>
      </form>
    </Panel>
  );
}

export function ReviewPanel({ id, handle, status, rate, defaultRate }: { id: string; handle: string; status: string; rate: number | null; defaultRate: number }) {
  const [h, setH] = useState(handle);
  const [r, setR] = useState(rate == null ? "" : String(rate));
  const [note, setNote] = useState("");
  const a = useAct();
  return (
    <Panel title={status === "pending" ? "Review application" : "Decision"} desc={status === "pending" ? "Approving puts their page live right away and emails them." : `Current status: ${status}.`}>
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Link" hint="flimza.com/…"><input className={inputCls} value={h} onChange={(e) => setH(e.target.value.toLowerCase().replace(/[^a-z0-9]/g, ""))} aria-label="Partner link" /></Field>
          <Field label="Commission" hint={`blank = default ${defaultRate}%`}><input type="number" className={inputCls} value={r} onChange={(e) => setR(e.target.value)} placeholder={String(defaultRate)} min={1} max={90} aria-label="Commission rate" /></Field>
        </div>
        <Field label="Note to the applicant" hint="optional, included in the email"><textarea className={cn(inputCls, "min-h-[80px]")} value={note} onChange={(e) => setNote(e.target.value)} aria-label="Review note" /></Field>
        <div className="flex flex-wrap items-center gap-2">
          {status !== "approved" && (
            <button disabled={a.pending} onClick={() => a.run(() => reviewAffiliate(id, "approve", { handle: h, rate: r === "" ? null : Number(r), note }), "Approved")} className="btn btn-brand btn-sm">Approve</button>
          )}
          {status !== "rejected" && (
            <button disabled={a.pending} onClick={() => a.run(() => reviewAffiliate(id, "reject", { note }), "Rejected")} className="btn btn-glass btn-sm text-bad">Reject</button>
          )}
          {status === "approved" && <button disabled={a.pending} onClick={() => a.run(() => setAffiliateStatus(id, "paused"), "Paused")} className="btn btn-glass btn-sm">Pause partner</button>}
          {status === "paused" && <button disabled={a.pending} onClick={() => a.run(() => setAffiliateStatus(id, "approved"), "Resumed")} className="btn btn-glass btn-sm">Resume</button>}
          <a.Msg />
        </div>
      </div>
    </Panel>
  );
}

export function EditPartner({ id, v }: { id: string; v: { handle: string; displayName: string; headline: string; avatarUrl: string; rate: number | null; payoutEmail: string; payoutMethod: string } }) {
  const [f, setF] = useState({ ...v, rate: v.rate == null ? "" : String(v.rate) });
  const a = useAct();
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <Panel title="Partner details" desc="Edit their page and payout details on their behalf.">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          a.run(() => editAffiliate(id, { ...f, rate: f.rate === "" ? null : Number(f.rate) }));
        }}
        className="space-y-4"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Link" hint="flimza.com/…"><input className={inputCls} value={f.handle} onChange={set("handle")} /></Field>
          <Field label="Name on page"><input className={inputCls} value={f.displayName} onChange={set("displayName")} /></Field>
          <Field label="Commission %" hint="blank = default"><input type="number" className={inputCls} value={f.rate} onChange={set("rate")} /></Field>
          <Field label="Photo link"><input className={inputCls} value={f.avatarUrl} onChange={set("avatarUrl")} /></Field>
          <Field label="Payout method">
            <select className={inputCls} value={f.payoutMethod} onChange={set("payoutMethod")}><option value="paypal">PayPal</option><option value="wise">Wise</option><option value="other">Other</option></select>
          </Field>
          <Field label="Payout email"><input className={inputCls} value={f.payoutEmail} onChange={set("payoutEmail")} /></Field>
        </div>
        <Field label="Note on their page"><textarea className={cn(inputCls, "min-h-[70px]")} value={f.headline} onChange={set("headline")} maxLength={220} /></Field>
        <div className="flex items-center gap-3"><button disabled={a.pending} className="btn btn-primary btn-sm">Save</button><a.Msg /></div>
      </form>
    </Panel>
  );
}

export function VoidButton({ id }: { id: string }) {
  const a = useAct();
  return (
    <button
      disabled={a.pending}
      onClick={() => {
        if (confirm("Void this commission? The partner won't be paid for it.")) a.run(() => voidCommission(id, "Voided by admin"), "Voided");
      }}
      className="text-xs text-white/45 hover:text-bad"
    >
      Void
    </button>
  );
}

export function PayButton({ id, amount }: { id: string; amount: string }) {
  const [ref, setRef] = useState("");
  const a = useAct();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <input className={cn(inputCls, "h-9 w-48 py-1.5 text-sm")} placeholder="PayPal or Wise reference" value={ref} onChange={(e) => setRef(e.target.value)} aria-label="Payment reference" />
      <button
        disabled={a.pending}
        onClick={() => {
          if (confirm(`Mark ${amount} as paid? Send the money in PayPal or Wise first.`)) a.run(() => recordPayout(id, ref), "Marked as paid");
        }}
        className="btn btn-brand btn-sm"
      >
        Mark {amount} paid
      </button>
      <a.Msg />
    </div>
  );
}

export function DevTools({ id }: { id: string }) {
  const a = useAct();
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-[12px] border border-dashed border-warn/40 bg-warn/5 p-3 text-sm">
      <span className="text-warn">Test tools (local only)</span>
      <button disabled={a.pending} onClick={() => a.run(() => simulateReferredPayment(id), "Added a $19.99 payment")} className="btn btn-glass btn-sm">Simulate a paid month</button>
      <button disabled={a.pending} onClick={() => a.run(() => releaseHeld(id), "Refund window skipped")} className="btn btn-glass btn-sm">Skip refund window</button>
      <a.Msg />
    </div>
  );
}
