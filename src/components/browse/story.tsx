"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { motion, useInView } from "motion/react";
import { ArrowRight, Bookmark, Heart, MessageCircle, Monitor, Smartphone, Tablet } from "@/components/icons";
import { Poster } from "../poster";

type Art = { slug: string; title: string; poster: string; accent: string };

const reveal = {
  initial: { opacity: 0, y: 32, filter: "blur(10px)" },
  whileInView: { opacity: 1, y: 0, filter: "blur(0px)" },
  viewport: { once: true, margin: "-80px" },
};

function Count({ to, suffix = "" }: { to: number; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const seen = useInView(ref, { once: true });
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!seen) return;
    const t0 = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / 1400);
      setN(Math.round(to * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [seen, to]);
  return <span ref={ref} className="tabular-nums">{n.toLocaleString()}{suffix}</span>;
}

/** The phone: a vertical player with artwork drifting upward, like swiping through episodes. */
function Phone({ art }: { art: Art[] }) {
  const list = [...art, ...art];
  return (
    <div className="relative mx-auto aspect-[9/19] w-[min(260px,70vw)] rounded-[44px] border border-white/15 bg-black p-2 shadow-[0_40px_120px_-30px_rgba(0,87,255,0.55)]">
      <div className="relative size-full overflow-hidden rounded-[36px]">
        {art.length > 0 ? (
          <div className="absolute inset-x-0 top-0 flex flex-col" style={{ animation: "scroll-up 38s linear infinite" }}>
            {list.map((a, k) => (
              <Poster key={`${a.slug}-${k}`} src={a.poster} title={a.title} accent={a.accent} showTitle={false} className="aspect-[9/16] w-full shrink-0" sizes="260px" />
            ))}
          </div>
        ) : (
          // No series yet: a sample clip keeps the phone alive.
          <video src="/samples/clip-1.mp4" autoPlay muted loop playsInline aria-hidden className="absolute inset-0 size-full object-cover" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/40" />
        <div className="absolute left-1/2 top-2 h-5 w-20 -translate-x-1/2 rounded-full bg-black" />
        <div className="absolute right-3 top-1/2 flex -translate-y-1/2 flex-col items-center gap-4 text-white/90">
          <Heart size={20} fill="currentColor" className="text-white" />
          <MessageCircle size={20} />
          <Bookmark size={20} />
        </div>
        <div className="absolute inset-x-4 bottom-5">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-white/60">Episode 7 · 1:32</p>
          <p className="mt-1 text-sm font-semibold uppercase leading-tight">{art[0]?.title ?? "Your next obsession"}</p>
          <div className="mt-3 h-[2px] rounded-full bg-white/20">
            <div className="h-full w-2/3 rounded-full bg-accent" />
          </div>
        </div>
      </div>
    </div>
  );
}

export function Story({ art, seriesCount, episodeCount }: { art: Art[]; seriesCount: number; episodeCount: number }) {
  return (
    <section className="px-page relative mt-20 sm:mt-28">
      <motion.div {...reveal} transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }} className="max-w-3xl">
        <p className="eyebrow">Flimza / The format</p>
        <h2 className="mt-4 text-balance text-[clamp(2.25rem,5vw,4.25rem)] font-semibold leading-[0.95] tracking-[-0.05em]">
          Cinema, re-cut for <span className="text-white/40">the screen in your hand.</span>
        </h2>
      </motion.div>

      <div className="mt-12 grid gap-2.5 lg:grid-cols-12 lg:grid-rows-[repeat(2,minmax(240px,auto))]">
        <motion.div {...reveal} transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }} className="hairline relative overflow-hidden rounded-[24px] bg-[#070709] p-6 sm:p-8 lg:col-span-5 lg:row-span-2">
          <div aria-hidden className="grid-bg absolute inset-0 [mask-image:radial-gradient(circle_at_50%_60%,black,transparent_70%)]" />
          <p className="eyebrow relative">01 · Vertical</p>
          <p className="relative mt-3 max-w-xs text-xl font-medium leading-snug tracking-[-0.02em]">Every frame shot for the way you actually hold your phone.</p>
          <div className="relative mt-10"><Phone art={art} /></div>
        </motion.div>

        <motion.div {...reveal} transition={{ duration: 0.8, delay: 0.08, ease: [0.22, 1, 0.36, 1] }} className="hairline flex flex-col justify-between rounded-[24px] bg-[#070709] p-8 lg:col-span-4">
          <p className="eyebrow">02 · Pace</p>
          <div>
            <p className="text-[clamp(4rem,8vw,7rem)] font-semibold leading-none tracking-[-0.06em]"><Count to={90} /><span className="text-white/30">s</span></p>
            <p className="mt-3 max-w-xs text-white/56">Episodes that fit between two stops. Every one ends on a cliffhanger.</p>
          </div>
        </motion.div>

        <motion.div {...reveal} transition={{ duration: 0.8, delay: 0.16, ease: [0.22, 1, 0.36, 1] }} className="relative flex flex-col justify-between overflow-hidden rounded-[24px] bg-accent p-8 lg:col-span-3">
          <div aria-hidden className="absolute -right-16 -top-16 size-56 rounded-full bg-white/15 blur-3xl" />
          <p className="relative font-mono text-[11px] uppercase tracking-[0.16em] text-white/70">03 · Free</p>
          <div className="relative">
            <p className="text-[clamp(4rem,7vw,6rem)] font-semibold leading-none tracking-[-0.06em]"><Count to={6} /></p>
            <p className="mt-3 text-white/85">free episodes on every series. Always.</p>
          </div>
        </motion.div>

        <motion.div {...reveal} transition={{ duration: 0.8, delay: 0.1, ease: [0.22, 1, 0.36, 1] }} className="hairline flex flex-col justify-between rounded-[24px] bg-[#070709] p-8 lg:col-span-3">
          <p className="eyebrow">04 · Library</p>
          {seriesCount === 0 ? (
            <div>
              <p className="text-5xl font-semibold tracking-[-0.05em]">Weekly</p>
              <p className="mt-3 max-w-xs text-white/56">New original series and episodes land every week.</p>
            </div>
          ) : (
          <div className="space-y-4">
            <div>
              <p className="text-5xl font-semibold tracking-[-0.05em]"><Count to={seriesCount} /></p>
              <p className="mt-1 text-sm text-white/56">original series</p>
            </div>
            <div>
              <p className="text-5xl font-semibold tracking-[-0.05em]"><Count to={episodeCount} suffix="+" /></p>
              <p className="mt-1 text-sm text-white/56">episodes, new ones every week</p>
            </div>
          </div>
          )}
        </motion.div>

        <motion.div {...reveal} transition={{ duration: 0.8, delay: 0.18, ease: [0.22, 1, 0.36, 1] }} className="hairline flex flex-col justify-between rounded-[24px] bg-[#070709] p-8 lg:col-span-4">
          <p className="eyebrow">05 · Anywhere</p>
          <div>
            <div className="flex items-end gap-5 text-white/80">
              <Smartphone size={34} strokeWidth={1.4} />
              <Tablet size={42} strokeWidth={1.4} />
              <Monitor size={52} strokeWidth={1.4} />
            </div>
            <p className="mt-5 max-w-xs text-white/56">Start on your phone, finish on your laptop. Your place is saved to the second.</p>
          </div>
        </motion.div>
      </div>
    </section>
  );
}

export function FinalCta() {
  const [email, setEmail] = useState("");
  return (
    <section className="px-page mt-28">
      <motion.div {...reveal} transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }} className="hairline relative overflow-hidden rounded-[28px] bg-[#050507] px-6 py-20 text-center sm:px-12 sm:py-28">
        <div aria-hidden className="pointer-events-none absolute left-1/2 top-full h-[520px] w-[min(900px,140vw)] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(0,87,255,0.55),transparent)] blur-2xl" style={{ animation: "breathe 10s ease-in-out infinite" }} />
        <div aria-hidden className="grid-bg absolute inset-0 [mask-image:radial-gradient(ellipse_at_50%_100%,black,transparent_65%)]" />
        <p className="eyebrow relative">Start tonight</p>
        <h2 className="relative mx-auto mt-5 max-w-3xl text-balance text-[clamp(2.25rem,5.5vw,4.75rem)] font-semibold leading-[0.95] tracking-[-0.05em]">Your next obsession is 90 seconds away.</h2>
        <form action="/signup" className="relative mx-auto mt-10 flex max-w-md flex-col gap-2 sm:flex-row">
          <input name="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@email.com" className="input-line h-12 sm:flex-1" aria-label="Email" />
          <button className="btn btn-brand group h-12 gap-2 rounded-[12px] px-6">
            Start free <ArrowRight size={17} className="transition-transform duration-300 group-hover:translate-x-1" />
          </button>
        </form>
        <p className="relative mt-4 font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">No card needed · <Link href="/pricing" className="hover:text-white">See pricing</Link></p>
      </motion.div>
    </section>
  );
}
