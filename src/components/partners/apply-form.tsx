"use client";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { applyAffiliate, checkHandle } from "@/lib/affiliate-actions";
import { cn } from "@/lib/utils";

const input = "w-full rounded-[12px] border border-white/10 bg-white/[0.03] px-4 py-3 text-[15px] outline-none transition placeholder:text-white/30 focus:border-accent focus:ring-4 focus:ring-accent/15";

const SOCIALS = [
  ["tiktok", "TikTok", "tiktok.com/@yourname"],
  ["instagram", "Instagram", "instagram.com/yourname"],
  ["youtube", "YouTube", "youtube.com/@yourname"],
  ["x", "X", "x.com/yourname"],
  ["facebook", "Facebook", "facebook.com/yourpage"],
  ["website", "Website or blog", "yoursite.com"],
] as const;

function Label({ children, hint }: { children: React.ReactNode; hint?: string }) {
  return (
    <span className="mb-2 flex items-baseline justify-between gap-3 text-sm font-medium text-white/80">
      {children}
      {hint && <span className="text-xs font-normal text-white/40">{hint}</span>}
    </span>
  );
}

export function ApplyForm({ name, email, contactEmail, suggested }: { name: string; email: string; contactEmail: string; suggested: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const [f, setF] = useState({ displayName: name, handle: suggested, country: "", contactEmail, phone: "", whatsapp: "", telegram: "", audience: "", niche: "", pitch: "", payoutMethod: "paypal", payoutEmail: email, agree: false });
  const [noWa, setNoWa] = useState(false);
  const [noTg, setNoTg] = useState(false);
  const [socials, setSocials] = useState<Record<string, string>>({});
  const [handleState, setHandleState] = useState<{ ok: boolean; msg: string } | null>({ ok: true, msg: "Available" });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  useEffect(() => {
    const h = f.handle;
    if (!h) return setHandleState(null);
    const t = setTimeout(async () => {
      const r = await checkHandle(h);
      setHandleState(r.ok ? { ok: true, msg: "Available" } : { ok: false, msg: r.error });
    }, 300);
    return () => clearTimeout(t);
  }, [f.handle]);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        setErr(null);
        start(async () => {
          const r = await applyAffiliate({ ...f, whatsapp: noWa ? "none" : f.whatsapp, telegram: noTg ? "none" : f.telegram, socials });
          if (!r.ok) return setErr(r.error);
          router.push("/partners/dashboard?applied=1");
        });
      }}
      className="space-y-10"
    >
      <section className="space-y-5">
        <p className="eyebrow">1 · About you</p>
        <div className="grid gap-5 sm:grid-cols-2">
          <label className="block">
            <Label hint="Shown on your page">Your name or brand</Label>
            <input className={input} value={f.displayName} onChange={set("displayName")} required maxLength={60} />
          </label>
          <label className="block">
            <Label>Country</Label>
            <input className={input} value={f.country} onChange={set("country")} placeholder="United States" maxLength={60} />
          </label>
        </div>
        <label className="block">
          <Label hint="Where we reply about your application">Contact email</Label>
          <input type="email" autoComplete="email" className={input} value={f.contactEmail} onChange={set("contactEmail")} placeholder="you@example.com" required maxLength={120} />
        </label>
        <label className="block">
          <Label hint="With country code">Phone number</Label>
          <input type="tel" autoComplete="tel" className={input} value={f.phone} onChange={set("phone")} placeholder="+1 505 555 0123" required maxLength={30} />
        </label>
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <Label>WhatsApp</Label>
            <input type="tel" aria-label="WhatsApp number" className={cn(input, noWa && "opacity-40")} value={noWa ? "" : f.whatsapp} onChange={set("whatsapp")} placeholder="+1 505 555 0123" required={!noWa} disabled={noWa} maxLength={30} />
            <div className="mt-2 flex flex-wrap gap-2 text-xs">
              <button type="button" onClick={() => setF({ ...f, whatsapp: f.phone })} disabled={noWa || !f.phone} className="rounded-full bg-white/[0.06] px-3 py-1 text-white/70 hover:text-white disabled:opacity-40">Same as phone</button>
              <button type="button" aria-pressed={noWa} onClick={() => setNoWa(!noWa)} className={cn("rounded-full px-3 py-1", noWa ? "bg-accent text-white" : "bg-white/[0.06] text-white/70 hover:text-white")}>I don&apos;t have WhatsApp</button>
            </div>
          </div>
          <div>
            <Label>Telegram</Label>
            <input aria-label="Telegram username" className={cn(input, noTg && "opacity-40")} value={noTg ? "" : f.telegram} onChange={set("telegram")} placeholder="@yourname" required={!noTg} disabled={noTg} maxLength={40} />
            <div className="mt-2 flex flex-wrap gap-2 text-xs">
              <button type="button" aria-pressed={noTg} onClick={() => setNoTg(!noTg)} className={cn("rounded-full px-3 py-1", noTg ? "bg-accent text-white" : "bg-white/[0.06] text-white/70 hover:text-white")}>I don&apos;t have Telegram</button>
            </div>
          </div>
        </div>
        <label className="block">
          <Label hint="Letters and numbers, short is best">Your link</Label>
          <div className={cn(input, "flex items-center gap-0 p-0 pl-4")}>
            <span className="text-white/45">flimza.com/</span>
            <input
              aria-label="Link name"
              className="w-full bg-transparent py-3 pr-4 outline-none"
              value={f.handle}
              onChange={(e) => setF({ ...f, handle: e.target.value.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 24) })}
              required
            />
          </div>
          {handleState && <span className={cn("mt-2 block text-xs", handleState.ok ? "text-good" : "text-bad")}>{handleState.msg}</span>}
        </label>
      </section>

      <section className="space-y-5">
        <p className="eyebrow">2 · Where your audience is</p>
        <div className="grid gap-5 sm:grid-cols-2">
          {SOCIALS.map(([k, l, ph]) => (
            <label key={k} className="block">
              <Label>{l}</Label>
              <input className={input} value={socials[k] ?? ""} onChange={(e) => setSocials({ ...socials, [k]: e.target.value })} placeholder={ph} maxLength={200} />
            </label>
          ))}
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <label className="block">
            <Label>Total audience</Label>
            <select className={input} value={f.audience} onChange={set("audience")} required>
              <option value="" disabled>Choose a range</option>
              {["Under 1K", "1K to 10K", "10K to 50K", "50K to 250K", "250K to 1M", "Over 1M"].map((o) => <option key={o}>{o}</option>)}
            </select>
          </label>
          <label className="block">
            <Label>Your niche</Label>
            <input className={input} value={f.niche} onChange={set("niche")} placeholder="Drama reviews, romance, K-drama, lifestyle…" maxLength={80} />
          </label>
        </div>
        <label className="block">
          <Label hint="A few sentences">How will you share Flimza?</Label>
          <textarea className={cn(input, "min-h-[120px] resize-y")} value={f.pitch} onChange={set("pitch")} required maxLength={1500} placeholder="Weekly TikToks reacting to the best series, a link in bio, a pinned post for my Discord…" />
        </label>
      </section>

      <section className="space-y-5">
        <p className="eyebrow">3 · Getting paid</p>
        <div className="grid gap-5 sm:grid-cols-[0.6fr_1.4fr]">
          <label className="block">
            <Label>Method</Label>
            <select className={input} value={f.payoutMethod} onChange={set("payoutMethod")}>
              <option value="paypal">PayPal</option>
              <option value="wise">Wise</option>
              <option value="other">Other (we&apos;ll email you)</option>
            </select>
          </label>
          <label className="block">
            <Label>Payout email</Label>
            <input type="email" className={input} value={f.payoutEmail} onChange={set("payoutEmail")} required maxLength={120} />
          </label>
        </div>
        <label className="flex items-start gap-3 text-sm text-white/70">
          <input type="checkbox" checked={f.agree} onChange={(e) => setF({ ...f, agree: e.target.checked })} className="mt-0.5 size-4 accent-[#0057ff]" />
          <span>I agree to the <Link href="/partners/terms" target="_blank" className="underline underline-offset-2">Partner Program terms</Link> and confirm the profiles above are mine.</span>
        </label>
      </section>

      {err && <p className="rounded-[12px] border border-bad/30 bg-bad/10 px-4 py-3 text-sm text-bad">{err}</p>}
      <button disabled={pending || handleState?.ok === false} className="btn btn-brand h-12 w-full text-[15px] sm:w-auto sm:px-10">
        {pending ? "Sending…" : "Send application"}
      </button>
    </form>
  );
}
