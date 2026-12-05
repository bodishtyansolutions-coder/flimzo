"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { privacySignal, readConsent, writeConsent } from "@/lib/consent";
import { cn } from "@/lib/utils";

function Toggle({ on, onChange, disabled, label }: { on: boolean; onChange?: (v: boolean) => void; disabled?: boolean; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange?.(!on)}
      className={cn("relative h-6 w-10 shrink-0 rounded-full transition-colors", on ? "bg-accent" : "bg-white/15", disabled && "opacity-50")}
    >
      <motion.span layout transition={{ type: "spring", stiffness: 500, damping: 35 }} className={cn("absolute top-0.5 size-5 rounded-full bg-white", on ? "right-0.5" : "left-0.5")} />
    </button>
  );
}

/** Cookie banner: equal-weight Accept and Reject, granular preferences, honors GPC/DNT. */
export function CookieConsent() {
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [signal, setSignal] = useState(false);

  useEffect(() => {
    const sig = privacySignal();
    setSignal(sig);
    const c = readConsent();
    if (!c) setOpen(true);
    else {
      setAnalytics(c.analytics && !sig);
      setMarketing(c.marketing && !sig);
    }
    const reopen = () => {
      const cur = readConsent();
      setAnalytics(!!cur?.analytics && !sig);
      setMarketing(!!cur?.marketing && !sig);
      setCustom(true);
      setOpen(true);
    };
    window.addEventListener("flimzo:cookies", reopen);
    return () => window.removeEventListener("flimzo:cookies", reopen);
  }, []);

  const save = (a: boolean, m: boolean) => {
    writeConsent({ analytics: a && !signal, marketing: m && !signal });
    setOpen(false);
    setCustom(false);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-label="Cookie preferences"
          initial={{ opacity: 0, y: 24, filter: "blur(6px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          exit={{ opacity: 0, y: 24 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="fixed inset-x-3 bottom-[76px] z-[80] max-w-[420px] rounded-[18px] border border-white/10 bg-[#0e0e11]/[0.98] p-4 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.9)] backdrop-blur-xl sm:p-5 md:bottom-5 md:left-5 md:right-auto"
        >
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/45">Privacy</p>
          <p className="mt-2 text-[14px] font-medium leading-snug sm:text-[15px]">We use cookies to keep Flimzo running and, with your OK, to understand how it&apos;s used.</p>
          <p className="mt-1.5 text-[12px] leading-relaxed text-white/56 sm:text-[13px]">
            Necessary cookies keep you signed in and secure. Analytics are off unless you allow them. Read the <Link href="/cookies" className="text-white underline underline-offset-2">Cookie Policy</Link>.
          </p>
          {signal && <p className="mt-2 text-[13px] text-white/70">Your browser sends a privacy signal (Global Privacy Control or Do Not Track), so analytics and marketing stay off.</p>}

          <AnimatePresence initial={false}>
            {custom && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                <div className="mt-4 divide-y divide-white/6 rounded-[12px] bg-white/4">
                  {[
                    { k: "n", t: "Strictly necessary", d: "Sign-in, security, checkout and your help chat. Always on.", on: true, dis: true },
                    { k: "a", t: "Analytics", d: "PostHog and our own anonymous stats, so we can fix problems and improve Flimzo.", on: analytics, set: setAnalytics, dis: signal },
                    { k: "m", t: "Marketing", d: "Measuring our ads on other sites. We don't use any yet; this stays off until we do.", on: marketing, set: setMarketing, dis: signal },
                  ].map((r) => (
                    <div key={r.k} className="flex items-start gap-3 p-3.5">
                      <div className="flex-1">
                        <p className="text-sm font-medium">{r.t}</p>
                        <p className="mt-0.5 text-xs leading-relaxed text-white/50">{r.d}</p>
                      </div>
                      <Toggle on={r.on} onChange={r.set} disabled={r.dis} label={r.t} />
                    </div>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="mt-4 grid grid-cols-2 gap-2">
            {custom ? (
              <>
                <button onClick={() => save(analytics, marketing)} className="btn btn-glass h-10 text-[13px] sm:text-sm">Save choices</button>
                <button onClick={() => save(true, true)} className="btn btn-primary h-10 text-[13px] sm:text-sm">Accept all</button>
              </>
            ) : (
              <>
                <button onClick={() => save(false, false)} className="btn btn-glass h-10 text-[13px] sm:text-sm">Reject all</button>
                <button onClick={() => save(true, true)} className="btn btn-primary h-10 text-[13px] sm:text-sm">Accept all</button>
                <button onClick={() => setCustom(true)} className="col-span-2 h-8 text-[13px] text-white/56 transition-colors hover:text-white">Customize</button>
              </>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
