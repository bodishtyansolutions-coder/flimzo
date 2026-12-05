"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { Bookmark, Check, ChevronUp, Flag, Link2, Share2, X } from "@/components/icons";
import { recordTaleRead, reportTale, toggleTaleSave, toggleTaleVote } from "@/lib/tale-actions";
import { REPORT_REASONS } from "@/lib/tales-meta";
import { cn } from "@/lib/utils";

type Res = { ok: true } | { ok: false; error: string; needLogin?: boolean };

/** Runs an action; sends people who aren't logged in to the login page and brings them back here. */
export function useLoginAware() {
  const router = useRouter();
  const path = usePathname();
  const [toast, setToast] = useState<string | null>(null);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);
  const handle = (r: Res) => {
    if (r.ok) return true;
    if (r.needLogin) router.push(`/login?next=${encodeURIComponent(path)}`);
    else setToast(r.error);
    return false;
  };
  const Toast = () => (
    <AnimatePresence>
      {toast && (
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }} role="status" className="fixed bottom-24 left-1/2 z-[80] -translate-x-1/2 rounded-full border border-white/10 bg-[#141416] px-4 py-2.5 text-sm shadow-2xl md:bottom-8">
          {toast}
        </motion.div>
      )}
    </AnimatePresence>
  );
  return { handle, Toast, setToast };
}

export function VoteButton({ id, votes, on, own, big }: { id: string; votes: number; on: boolean; own?: boolean; big?: boolean }) {
  const [st, setSt] = useState({ votes, on });
  const [, start] = useTransition();
  const { handle, Toast } = useLoginAware();
  return (
    <>
      <motion.button
        whileTap={{ scale: 0.9 }}
        disabled={own}
        title={own ? "This is your story" : st.on ? "Remove your vote" : "Vote for this story"}
        aria-pressed={st.on}
        onClick={() => {
          const prev = st;
          setSt({ on: !st.on, votes: st.votes + (st.on ? -1 : 1) });
          start(async () => {
            const r = await toggleTaleVote(id);
            if (!handle(r)) setSt(prev);
            else if (r.ok) setSt({ on: r.on, votes: r.votes });
          });
        }}
        className={cn(
          "flex items-center gap-1.5 rounded-full border font-semibold tabular-nums transition-colors disabled:opacity-60",
          big ? "h-11 px-5 text-[15px]" : "h-9 px-3.5 text-sm",
          st.on ? "border-accent bg-accent text-white" : "border-white/12 text-white hover:border-white/30",
        )}
      >
        <motion.span key={String(st.on)} initial={{ y: st.on ? 6 : 0 }} animate={{ y: 0 }} className="flex">
          <ChevronUp size={big ? 20 : 17} weight="bold" />
        </motion.span>
        {st.votes}
        {big && <span className="font-medium">{st.on ? "Voted" : "Vote"}</span>}
      </motion.button>
      <Toast />
    </>
  );
}

export function SaveButton({ id, on }: { id: string; on: boolean }) {
  const [saved, setSaved] = useState(on);
  const [, start] = useTransition();
  const { handle, Toast } = useLoginAware();
  return (
    <>
      <button
        aria-pressed={saved}
        onClick={() => {
          setSaved(!saved);
          start(async () => {
            const r = await toggleTaleSave(id);
            if (!handle(r)) setSaved(saved);
          });
        }}
        className={cn("btn btn-sm gap-2", saved ? "btn-primary" : "btn-glass")}
      >
        <Bookmark size={16} weight={saved ? "fill" : "regular"} /> {saved ? "Saved" : "Save"}
      </button>
      <Toast />
    </>
  );
}

export function ShareButton({ title, path }: { title: string; path: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      onClick={async () => {
        const url = `${location.origin}${path}`;
        if (navigator.share) {
          try {
            await navigator.share({ title, url });
            return;
          } catch {
            /* closed */
          }
        }
        await navigator.clipboard?.writeText(url);
        setDone(true);
        setTimeout(() => setDone(false), 2000);
      }}
      className="btn btn-glass btn-sm gap-2"
    >
      {done ? <Check size={16} /> : <Share2 size={16} />} {done ? "Link copied" : "Share"}
    </button>
  );
}

export function CopyLink({ path, label = "Copy link" }: { path: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      onClick={async () => {
        await navigator.clipboard?.writeText(`${location.origin}${path}`);
        setDone(true);
        setTimeout(() => setDone(false), 2000);
      }}
      className="btn btn-glass btn-sm gap-2"
    >
      {done ? <Check size={16} /> : <Link2 size={16} />} {done ? "Copied" : label}
    </button>
  );
}

/** Report dialog for a story or one of its comments. */
export function ReportButton({ id, commentId, small }: { id: string; commentId?: number; small?: boolean }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [sent, setSent] = useState(false);
  const [pending, start] = useTransition();
  const { handle, Toast } = useLoginAware();
  return (
    <>
      <button onClick={() => setOpen(true)} className={small ? "text-xs text-white/40 hover:text-white" : "btn btn-glass btn-sm gap-2"} aria-label="Report">
        {small ? "Report" : (<><Flag size={16} /> Report</>)}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[90] grid place-items-center bg-black/70 p-4 backdrop-blur-sm" onClick={() => setOpen(false)}>
            <motion.div initial={{ y: 16, scale: 0.98 }} animate={{ y: 0, scale: 1 }} exit={{ y: 16, scale: 0.98 }} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal className="card w-full max-w-md p-6">
              <div className="flex items-start justify-between gap-4">
                <h2 className="text-lg font-semibold">{sent ? "Thanks for telling us" : commentId ? "Report this comment" : "Report this story"}</h2>
                <button onClick={() => setOpen(false)} aria-label="Close" className="text-white/50 hover:text-white"><X size={20} /></button>
              </div>
              {sent ? (
                <p className="mt-3 text-sm leading-relaxed text-white/60">Our team will look at it. If several people report the same thing, we hide it right away until we&apos;ve checked.</p>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    start(async () => {
                      if (handle(await reportTale(id, reason, note, commentId))) setSent(true);
                    });
                  }}
                  className="mt-4 space-y-2"
                >
                  {REPORT_REASONS.map(([k, l]) => (
                    <label key={k} className={cn("flex cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm transition-colors", reason === k ? "border-accent bg-accent/10" : "border-white/8 hover:border-white/20")}>
                      <input type="radio" name="reason" value={k} checked={reason === k} onChange={() => setReason(k)} className="accent-[#0057ff]" /> {l}
                    </label>
                  ))}
                  <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={3} placeholder="Anything we should know? (optional)" className="input mt-2 h-auto w-full py-2.5" />
                  <button disabled={!reason || pending} className="btn btn-brand btn-sm mt-2 w-full">Send report</button>
                </form>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      <Toast />
    </>
  );
}

/** Reports how far down the story a reader got, at most every few seconds. */
export function ReadTracker({ id, target }: { id: string; target: string }) {
  const best = useRef(0);
  const sent = useRef(-1);
  useEffect(() => {
    const el = document.getElementById(target);
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      const seen = Math.min(r.height, Math.max(0, window.innerHeight - r.top));
      best.current = Math.max(best.current, Math.round((seen / Math.max(1, r.height)) * 100));
    };
    const flush = () => {
      if (best.current > sent.current && best.current >= 10) {
        sent.current = best.current;
        recordTaleRead(id, best.current).catch(() => {});
      }
    };
    measure();
    window.addEventListener("scroll", measure, { passive: true });
    const t = setInterval(flush, 5000);
    const hide = () => document.visibilityState === "hidden" && flush();
    document.addEventListener("visibilitychange", hide);
    return () => {
      window.removeEventListener("scroll", measure);
      clearInterval(t);
      document.removeEventListener("visibilitychange", hide);
      flush();
    };
  }, [id, target]);
  return null;
}

/** Thin progress line at the top while reading. */
export function ReadProgress({ target }: { target: string }) {
  const [p, setP] = useState(0);
  useEffect(() => {
    const el = document.getElementById(target);
    if (!el) return;
    const on = () => {
      const r = el.getBoundingClientRect();
      setP(Math.max(0, Math.min(1, (window.innerHeight - r.top) / r.height)));
    };
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, [target]);
  return <div aria-hidden className="fixed inset-x-0 top-0 z-[60] h-[3px] origin-left bg-accent" style={{ transform: `scaleX(${p})` }} />;
}
