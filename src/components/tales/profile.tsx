"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Check, Loader2, Pencil, Trash2 } from "@/components/icons";
import { deleteTale, respondToDeal, updateProfileInfo, updateStoryPayout } from "@/lib/tale-actions";
import { money } from "@/lib/tales-meta";
import { cn } from "@/lib/utils";

function useRun() {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const router = useRouter();
  const run = (fn: () => Promise<{ ok: true } | { ok: false; error: string }>, okText = "Saved", after?: () => void) =>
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

export function ProfileForm({ handle, bio }: { handle: string; bio: string }) {
  const [f, setF] = useState({ handle, bio });
  const a = useRun();
  const router = useRouter();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        a.run(async () => {
          const r = await updateProfileInfo(f);
          if (r.ok && r.handle !== handle) router.replace(`/u/${r.handle}?tab=edit`);
          return r;
        });
      }}
      className="card max-w-xl space-y-5 p-6"
    >
      <div>
        <label htmlFor="p-handle" className="text-sm font-medium text-white/70">Username</label>
        <div className="mt-2 flex items-center rounded-[10px] border border-white/10 bg-white/[0.03] pl-3.5 focus-within:border-accent">
          <span className="text-white/40">flimza.com/u/</span>
          <input id="p-handle" value={f.handle} onChange={(e) => setF({ ...f, handle: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "") })} maxLength={20} className="h-11 flex-1 bg-transparent pr-3 outline-none" />
        </div>
      </div>
      <div>
        <label htmlFor="p-bio" className="text-sm font-medium text-white/70">About you</label>
        <textarea id="p-bio" value={f.bio} onChange={(e) => setF({ ...f, bio: e.target.value })} maxLength={300} rows={3} placeholder="A line or two about you" className="input mt-2 h-auto w-full py-3" />
      </div>
      <div className="flex items-center gap-3">
        <button disabled={a.pending} className="btn btn-brand btn-sm">Save profile</button>
        <a.Msg />
      </div>
    </form>
  );
}

export function PayoutForm({ method, email }: { method: string; email: string }) {
  const [f, setF] = useState({ method: method || "paypal", email });
  const a = useRun();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        a.run(() => updateStoryPayout(f));
      }}
      className="card space-y-4 p-6"
    >
      <p className="font-semibold">Where we send your money</p>
      <div className="flex gap-2">
        {["paypal", "wise"].map((m) => (
          <button type="button" key={m} onClick={() => setF({ ...f, method: m })} className={cn("h-10 rounded-full border px-4 text-sm", f.method === m ? "border-accent bg-accent/15" : "border-white/12 text-white/70")}>{m === "paypal" ? "PayPal" : "Wise"}</button>
        ))}
      </div>
      <input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} placeholder={`Your ${f.method === "paypal" ? "PayPal" : "Wise"} email`} aria-label="Payout email" className="input w-full" />
      <div className="flex items-center gap-3">
        <button disabled={a.pending} className="btn btn-brand btn-sm">Save</button>
        <a.Msg />
      </div>
    </form>
  );
}

export function DeleteTaleButton({ id }: { id: string }) {
  const [sure, setSure] = useState(false);
  const a = useRun();
  return sure ? (
    <span className="flex items-center gap-2 text-sm">
      Delete for good?
      <button onClick={() => a.run(() => deleteTale(id), "Deleted")} disabled={a.pending} className="font-semibold text-bad hover:underline">Delete</button>
      <button onClick={() => setSure(false)} className="text-white/50 hover:text-white">Keep</button>
    </span>
  ) : (
    <button onClick={() => setSure(true)} className="flex items-center gap-1 text-sm text-white/45 hover:text-bad"><Trash2 size={14} /> Delete</button>
  );
}

export function EditTaleLink({ id }: { id: string }) {
  return <Link href={`/stories/new?id=${id}`} className="flex items-center gap-1 text-sm text-white/70 hover:text-white"><Pencil size={14} /> Edit</Link>;
}

export type DealView = { id: string; status: string; optionCents: number; sharePct: number; optionMonths: number; reversionMonths: number; note: string; respondBy: string; signedName: string | null; signedAt: string | null; tale: { title: string; slug: string } };

const daysUntil = (iso: string) => Math.max(0, Math.ceil((Date.parse(iso) - Date.now()) / 86400000));

export function DealCard({ d, legalHint }: { d: DealView; legalHint: string }) {
  const [name, setName] = useState("");
  const [agree, setAgree] = useState(false);
  const a = useRun();
  const open = d.status === "offered";
  const daysLeft = daysUntil(d.respondBy);
  return (
    <div className={cn("card overflow-hidden", open && "border-accent/40")}>
      {open && <div className="bg-accent px-6 py-2.5 text-sm font-semibold">Flimza wants to make your story into a series · {daysLeft} day{daysLeft === 1 ? "" : "s"} to reply</div>}
      <div className="p-6">
        <Link href={`/stories/${d.tale.slug}`} className="text-lg font-semibold hover:underline">{d.tale.title}</Link>
        <dl className="mt-5 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-white/[0.04] p-4"><dt className="text-xs text-white/45">Your share</dt><dd className="mt-1 text-2xl font-semibold tabular-nums">{d.sharePct}%</dd><dd className="text-xs text-white/45">of the series&apos; net revenue, monthly</dd></div>
          <div className="rounded-xl bg-white/[0.04] p-4"><dt className="text-xs text-white/45">Paid when you sign</dt><dd className="mt-1 text-2xl font-semibold tabular-nums">{d.optionCents > 0 ? money(d.optionCents) : "None"}</dd><dd className="text-xs text-white/45">{d.optionCents > 0 ? "yours to keep" : "you earn from revenue"}</dd></div>
          <div className="rounded-xl bg-white/[0.04] p-4"><dt className="text-xs text-white/45">Rights come back</dt><dd className="mt-1 text-2xl font-semibold tabular-nums">{d.reversionMonths} mo</dd><dd className="text-xs text-white/45">if no series is out by then</dd></div>
        </dl>
        {d.note && <p className="mt-4 whitespace-pre-line rounded-xl border border-white/8 p-4 text-sm leading-relaxed text-white/70">{d.note}</p>}
        <p className="mt-4 text-xs leading-relaxed text-white/45">Flimza gets the exclusive right to make a series from this story for {d.optionMonths} months. You&apos;re credited as &quot;Based on a true story by&quot; your name or pen name. {legalHint}</p>
        {open ? (
          <div className="mt-6 space-y-3 border-t border-white/8 pt-5">
            <label className="flex items-start gap-3 text-sm">
              <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1 size-4 accent-[#0057ff]" />
              <span>I&apos;ve read the <Link href="/stories/terms" target="_blank" className="underline">Story Adaptation terms</Link> and agree to them for this story.</span>
            </label>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Type your full legal name to sign" aria-label="Full legal name" className="input w-full font-medium" />
            <div className="flex flex-wrap items-center gap-3">
              <button disabled={!agree || name.trim().split(/\s+/).length < 2 || a.pending} onClick={() => a.run(() => respondToDeal(d.id, true, name), "Signed. Welcome aboard!")} className="btn btn-brand btn-sm gap-2">
                {a.pending ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} Sign the deal
              </button>
              <button disabled={a.pending} onClick={() => a.run(() => respondToDeal(d.id, false), "Declined")} className="btn btn-glass btn-sm">No, thanks</button>
              <a.Msg />
            </div>
          </div>
        ) : (
          <p className="mt-5 border-t border-white/8 pt-4 text-sm text-white/55">
            {d.status === "signed" ? `Signed by ${d.signedName} on ${new Date(d.signedAt!).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}.` : d.status === "declined" ? "You declined this offer." : d.status === "withdrawn" ? "Flimza withdrew this offer." : "This offer expired."}
          </p>
        )}
      </div>
    </div>
  );
}
