"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { updateMyPage, updatePayout } from "@/lib/affiliate-actions";
import { cn } from "@/lib/utils";

const input = "w-full rounded-[12px] border border-white/10 bg-white/[0.03] px-4 py-2.5 text-[15px] outline-none transition placeholder:text-white/30 focus:border-accent focus:ring-4 focus:ring-accent/15";

export function CopyLink({ url, short }: { url: string; short: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <code className="flex-1 truncate rounded-[12px] border border-white/10 bg-black/40 px-4 py-3 text-lg font-semibold tracking-[-0.01em]">{short}</code>
      <button
        type="button"
        onClick={async () => {
          await navigator.clipboard.writeText(url).catch(() => {});
          setDone(true);
          setTimeout(() => setDone(false), 1600);
        }}
        className="btn btn-brand h-12 px-6"
      >
        {done ? "Copied" : "Copy link"}
      </button>
      <a href={url} target="_blank" rel="noreferrer" className="btn btn-glass h-12 px-5">Open page</a>
    </div>
  );
}

function useSaver() {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const router = useRouter();
  return {
    pending,
    msg,
    run: (fn: () => Promise<{ ok: true } | { ok: false; error: string }>) =>
      start(async () => {
        const r = await fn();
        setMsg(r.ok ? { ok: true, t: "Saved" } : { ok: false, t: r.error });
        if (r.ok) router.refresh();
      }),
  };
}

export function PageEditor({ displayName, headline, avatarUrl, handle }: { displayName: string; headline: string; avatarUrl: string; handle: string }) {
  const [f, setF] = useState({ displayName, headline, avatarUrl });
  const s = useSaver();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        s.run(() => updateMyPage(f));
      }}
      className="space-y-4"
    >
      <label className="block text-sm text-white/60">
        Name on your page
        <input className={cn(input, "mt-1.5")} value={f.displayName} onChange={(e) => setF({ ...f, displayName: e.target.value })} maxLength={60} />
      </label>
      <label className="block text-sm text-white/60">
        Your note to visitors <span className="text-white/35">({220 - f.headline.length} left)</span>
        <textarea className={cn(input, "mt-1.5 min-h-[90px]")} value={f.headline} onChange={(e) => setF({ ...f, headline: e.target.value })} maxLength={220} placeholder="The series I can't stop watching. Your first month is on me." />
      </label>
      <label className="block text-sm text-white/60">
        Photo link <span className="text-white/35">(https, square works best)</span>
        <input className={cn(input, "mt-1.5")} value={f.avatarUrl} onChange={(e) => setF({ ...f, avatarUrl: e.target.value })} placeholder="https://…" maxLength={400} />
      </label>
      <div className="flex items-center gap-3">
        <button disabled={s.pending} className="btn btn-primary btn-sm">{s.pending ? "Saving…" : "Save page"}</button>
        <a href={`/${handle}`} target="_blank" rel="noreferrer" className="text-sm text-white/56 underline-offset-2 hover:underline">Preview</a>
        {s.msg && <span className={cn("text-sm", s.msg.ok ? "text-good" : "text-bad")}>{s.msg.t}</span>}
      </div>
    </form>
  );
}

export function PayoutEditor({ method, email }: { method: string; email: string }) {
  const [f, setF] = useState({ payoutMethod: method, payoutEmail: email });
  const s = useSaver();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        s.run(() => updatePayout(f));
      }}
      className="space-y-4"
    >
      <div className="grid gap-3 sm:grid-cols-[0.6fr_1.4fr]">
        <select aria-label="Payout method" className={input} value={f.payoutMethod} onChange={(e) => setF({ ...f, payoutMethod: e.target.value })}>
          <option value="paypal">PayPal</option>
          <option value="wise">Wise</option>
          <option value="other">Other</option>
        </select>
        <input aria-label="Payout email" type="email" className={input} value={f.payoutEmail} onChange={(e) => setF({ ...f, payoutEmail: e.target.value })} />
      </div>
      <div className="flex items-center gap-3">
        <button disabled={s.pending} className="btn btn-primary btn-sm">{s.pending ? "Saving…" : "Save payout details"}</button>
        {s.msg && <span className={cn("text-sm", s.msg.ok ? "text-good" : "text-bad")}>{s.msg.t}</span>}
      </div>
    </form>
  );
}
