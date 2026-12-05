"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, ArrowRight, Check, CheckCircle2, Loader2, ShieldCheck } from "@/components/icons";
import { saveTaleDraft, submitTale, type TaleInput } from "@/lib/tale-actions";
import { AGREEMENT_POINTS, PROMPTS, THEMES, WARNINGS, readMinutes } from "@/lib/tales-meta";
import { cn } from "@/lib/utils";

const STEPS = ["Your story", "Details", "Preview", "Agreement"];
const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

export function Writer({ initial, name, prompt }: { initial: TaleInput & { reviewNote?: string }; name: string; prompt?: string }) {
  const [f, setF] = useState<TaleInput>({ ...initial, title: initial.title || prompt || "" });
  const [step, setStep] = useState(0);
  const [agree, setAgree] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState<"idle" | "saving" | "saved">(initial.id ? "saved" : "idle");
  const [done, setDone] = useState<{ slug: string; status: string } | null>(null);
  const [pending, start] = useTransition();
  const idRef = useRef(initial.id);
  const first = useRef(true);
  const set = <K extends keyof TaleInput>(k: K, v: TaleInput[K]) => setF((x) => ({ ...x, [k]: v }));

  // autosave a draft two seconds after the last change
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (done || (!f.title.trim() && !f.body.trim())) return;
    const t = setTimeout(async () => {
      setSaved("saving");
      const r = await saveTaleDraft({ ...f, id: idRef.current });
      if (r.ok) {
        idRef.current = r.id;
        setSaved("saved");
        if (!location.search.includes("id=")) history.replaceState(null, "", `/stories/new?id=${r.id}`);
      } else setSaved("idle");
    }, 1500);
    return () => clearTimeout(t);
  }, [f, done]);

  const n = words(f.body);
  const check = (s: number): string | null => {
    if (s === 0) {
      if (f.title.trim().length < 6) return "Give your story a title (at least 6 characters).";
      if (f.hook.trim().length < 20) return "Write a one-line hook of at least 20 characters.";
      if (n < 150) return `Your story needs at least 150 words. It has ${n}.`;
    }
    if (s === 1 && !f.themes.length) return "Pick at least one theme.";
    return null;
  };
  const go = (to: number) => {
    for (let s = step; s < to; s++) {
      const e = check(s);
      if (e) {
        setErr(e);
        setStep(s);
        return;
      }
    }
    setErr(null);
    setStep(to);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  if (done)
    return (
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="card mx-auto mt-10 max-w-xl p-8 text-center sm:p-12">
        <motion.span initial={{ scale: 0.5 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 260, damping: 16 }} className="mx-auto grid size-16 place-items-center rounded-full bg-accent text-white">
          <Check size={30} weight="bold" />
        </motion.span>
        <h2 className="mt-6 text-2xl font-semibold tracking-tight">{done.status === "published" ? "Your story is live" : "Thank you for sharing"}</h2>
        <p className="mt-3 text-[15px] leading-relaxed text-white/60">
          {done.status === "published"
            ? "People can read, vote and comment on it now. We'll tell you when it gets attention."
            : "Our team reads every story before it goes public, usually within two days. We'll let you know as soon as it's up, or if anything needs a change."}
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-2">
          <Link href={`/stories/${done.slug}`} className="btn btn-brand btn-sm">See your story</Link>
          <Link href="/u/me" className="btn btn-glass btn-sm">Go to your profile</Link>
        </div>
      </motion.div>
    );

  return (
    <div className="mx-auto max-w-[760px]">
      <ol className="flex items-center gap-2">
        {STEPS.map((l, i) => (
          <li key={l} className="flex flex-1 flex-col gap-2">
            <button onClick={() => (i < step ? (setErr(null), setStep(i)) : go(i))} className="h-1 w-full overflow-hidden rounded-full bg-white/10" aria-label={`Step ${i + 1}: ${l}`}>
              <motion.span className="block h-full bg-accent" initial={false} animate={{ width: i <= step ? "100%" : "0%" }} transition={{ duration: 0.4 }} />
            </button>
            <span className={cn("hidden text-xs sm:block", i === step ? "text-white" : "text-white/40")}>{i + 1}. {l}</span>
          </li>
        ))}
      </ol>
      <div className="mt-3 flex h-5 items-center justify-end text-xs text-white/40" aria-live="polite">
        {saved === "saving" ? <span className="flex items-center gap-1.5"><Loader2 size={12} className="animate-spin" /> Saving draft</span> : saved === "saved" ? <span className="flex items-center gap-1.5"><Check size={12} /> Draft saved</span> : null}
      </div>

      {initial.reviewNote && (
        <div className="mt-3 rounded-2xl border border-warn/25 bg-warn/[0.06] p-4 text-sm text-white/75"><b className="text-warn">Note from our team:</b> {initial.reviewNote}</div>
      )}

      <AnimatePresence mode="wait">
        <motion.div key={step} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.22 }} className="mt-6">
          {step === 0 && (
            <div className="space-y-6">
              <div>
                <label className="text-sm font-medium text-white/70" htmlFor="t-title">Title</label>
                <input id="t-title" value={f.title} onChange={(e) => set("title", e.target.value)} maxLength={120} placeholder="The day I found out…" className="mt-2 w-full border-0 border-b border-white/12 bg-transparent pb-3 text-[clamp(1.6rem,4vw,2.4rem)] font-semibold tracking-[-0.03em] outline-none placeholder:text-white/20 focus:border-accent" />
              </div>
              <div>
                <label className="text-sm font-medium text-white/70" htmlFor="t-hook">The hook <span className="text-white/35">· one line that makes people want to read it</span></label>
                <textarea id="t-hook" value={f.hook} onChange={(e) => set("hook", e.target.value)} maxLength={280} rows={2} placeholder="My sister got married in secret, and I found out from the photographer." className="input mt-2 h-auto w-full resize-none py-3" />
                <p className="mt-1 text-right text-xs text-white/35 tabular-nums">{f.hook.length}/280</p>
              </div>
              <div>
                <div className="flex items-end justify-between gap-3">
                  <label className="text-sm font-medium text-white/70" htmlFor="t-body">Your story</label>
                  <span className={cn("text-xs tabular-nums", n >= 150 ? "text-good" : "text-white/40")}>{n.toLocaleString()} words{n >= 150 ? ` · ${readMinutes(f.body)} min read` : " · 150 minimum"}</span>
                </div>
                <textarea id="t-body" value={f.body} onChange={(e) => set("body", e.target.value)} maxLength={30000} rows={16} placeholder={"Tell it the way you'd tell a friend. Where were you, who was there, what happened, and how did it change things?\n\nLeave an empty line between paragraphs."} className="input mt-2 h-auto min-h-[360px] w-full py-4 text-[16px] leading-[1.75]" />
                <p className="mt-2 text-xs leading-relaxed text-white/40">Change the names of real people and leave out anything that could identify them, like addresses, workplaces or phone numbers.</p>
              </div>
              {!f.body && (
                <div>
                  <p className="text-xs text-white/40">Stuck? Start from one of these:</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {PROMPTS.map((p) => (
                      <button key={p} onClick={() => set("title", p)} className="rounded-full border border-white/10 px-3 py-1.5 text-xs text-white/65 transition-colors hover:border-white/30 hover:text-white">{p}</button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {step === 1 && (
            <div className="space-y-8">
              <div>
                <p className="font-semibold">Themes <span className="font-normal text-white/40">· pick up to 3</span></p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {THEMES.map((t) => {
                    const on = f.themes.includes(t);
                    return (
                      <button key={t} aria-pressed={on} onClick={() => set("themes", on ? f.themes.filter((x) => x !== t) : f.themes.length < 3 ? [...f.themes, t] : f.themes)} className={cn("h-9 rounded-full border px-4 text-sm transition-colors", on ? "border-accent bg-accent text-white" : "border-white/12 text-white/70 hover:border-white/30")}>{t}</button>
                    );
                  })}
                </div>
              </div>
              <div>
                <p className="font-semibold">Content notes <span className="font-normal text-white/40">· so readers know what&apos;s ahead</span></p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {WARNINGS.map((t) => {
                    const on = f.warnings.includes(t);
                    return (
                      <button key={t} aria-pressed={on} onClick={() => set("warnings", on ? f.warnings.filter((x) => x !== t) : [...f.warnings, t])} className={cn("h-9 rounded-full border px-4 text-sm transition-colors", on ? "border-white bg-white text-black" : "border-white/12 text-white/70 hover:border-white/30")}>{t}</button>
                    );
                  })}
                </div>
              </div>
              <div>
                <p className="font-semibold">How should we show your name?</p>
                <div className="mt-3 grid gap-2 sm:grid-cols-3">
                  {[
                    ["name", name, "Your profile name"],
                    ["pen", "A pen name", "Pick any name"],
                    ["anon", "Anonymous", "Only our team knows it's you"],
                  ].map(([k, l, d]) => {
                    const on = k === "anon" ? f.anonymous : k === "pen" ? !f.anonymous && f.penName !== "" : !f.anonymous && f.penName === "";
                    return (
                      <button
                        key={k}
                        onClick={() => setF((x) => ({ ...x, anonymous: k === "anon", penName: k === "pen" ? x.penName || "Storyteller" : "" }))}
                        className={cn("rounded-2xl border p-4 text-left transition-colors", on ? "border-accent bg-accent/10" : "border-white/10 hover:border-white/25")}
                      >
                        <p className="truncate font-medium">{l}</p>
                        <p className="mt-0.5 text-xs text-white/45">{d}</p>
                      </button>
                    );
                  })}
                </div>
                {!f.anonymous && f.penName !== "" && (
                  <input value={f.penName} onChange={(e) => set("penName", e.target.value)} maxLength={40} placeholder="Pen name" aria-label="Pen name" className="input mt-3 w-full sm:w-80" />
                )}
              </div>
            </div>
          )}

          {step === 2 && (
            <article className="card p-6 sm:p-10">
              <div className="flex flex-wrap gap-1.5">{f.themes.map((t) => <span key={t} className="rounded-full bg-white/6 px-2.5 py-1 text-xs text-white/60">{t}</span>)}</div>
              <h2 className="mt-4 text-balance text-[clamp(1.8rem,4vw,2.6rem)] font-semibold leading-[1.05] tracking-[-0.04em]">{f.title}</h2>
              <p className="mt-3 text-lg text-white/60">{f.hook}</p>
              <p className="mt-4 text-sm text-white/45">By {f.anonymous ? "Anonymous" : f.penName || name} · {readMinutes(f.body)} min read</p>
              <div className="mt-6 space-y-4 border-t border-white/8 pt-6 text-[1.05rem] leading-[1.8] text-white/85">
                {f.body.split(/\n\s*\n/).filter((p) => p.trim()).map((p, i) => <p key={i} className="whitespace-pre-line">{p.trim()}</p>)}
              </div>
            </article>
          )}

          {step === 3 && (
            <div>
              <div className="flex items-center gap-3">
                <span className="grid size-10 place-items-center rounded-full bg-accent/15 text-[#8db2ff]"><ShieldCheck size={20} /></span>
                <div>
                  <p className="font-semibold">Story Submission Agreement</p>
                  <p className="text-sm text-white/45">The short version. <Link href="/stories/terms" target="_blank" className="underline hover:text-white">Read the full agreement</Link></p>
                </div>
              </div>
              <ul className="mt-6 space-y-3">
                {AGREEMENT_POINTS.map(([t, d], i) => (
                  <motion.li key={t} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }} className="card flex gap-3 p-4">
                    <CheckCircle2 size={19} className="mt-0.5 shrink-0 text-accent" />
                    <div>
                      <p className="font-medium">{t}</p>
                      <p className="mt-0.5 text-sm leading-relaxed text-white/55">{d}</p>
                    </div>
                  </motion.li>
                ))}
              </ul>
              <label className={cn("mt-6 flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition-colors", agree ? "border-accent bg-accent/10" : "border-white/12 hover:border-white/25")}>
                <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1 size-4 accent-[#0057ff]" />
                <span className="text-sm leading-relaxed">I have read and agree to the <Link href="/stories/terms" target="_blank" className="underline">Story Submission Agreement</Link>. This story is true and mine to share, and I am 18 or older.</span>
              </label>
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      {err && <p role="alert" className="mt-5 text-sm text-bad">{err}</p>}

      <div className="mt-8 flex items-center justify-between gap-3 border-t border-white/8 pt-6">
        {step > 0 ? (
          <button onClick={() => (setErr(null), setStep(step - 1))} className="btn btn-glass btn-sm gap-2"><ArrowLeft size={16} /> Back</button>
        ) : (
          <Link href="/stories" className="text-sm text-white/50 hover:text-white">Cancel</Link>
        )}
        {step < 3 ? (
          <button onClick={() => go(step + 1)} className="btn btn-brand btn-sm gap-2">{step === 2 ? "Looks good" : "Continue"} <ArrowRight size={16} /></button>
        ) : (
          <button
            disabled={!agree || pending}
            onClick={() =>
              start(async () => {
                setErr(null);
                const r = await submitTale({ ...f, id: idRef.current, agree });
                if (r.ok) setDone({ slug: r.slug, status: r.status });
                else setErr(r.error);
              })
            }
            className="btn btn-brand btn-sm gap-2"
          >
            {pending && <Loader2 size={16} className="animate-spin" />} Share my story
          </button>
        )}
      </div>
    </div>
  );
}
