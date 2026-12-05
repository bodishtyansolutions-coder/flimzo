"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { ArrowRight, ChevronUp, MessageCircle, Pencil } from "@/components/icons";
import { Avatar } from "@/components/social/avatar";
import { PROMPTS, type TaleCard } from "@/lib/tales-meta";

type Item = { kind: "tale"; t: TaleCard } | { kind: "prompt"; text: string };

function Tile({ it }: { it: Item }) {
  if (it.kind === "prompt")
    return (
      <Link href={`/stories/new?prompt=${encodeURIComponent(it.text)}`} className="block rounded-[18px] border border-dashed border-white/12 bg-white/[0.02] p-5 transition-colors hover:border-white/30">
        <p className="eyebrow !text-[10px]">Write about</p>
        <p className="mt-2 text-[17px] font-semibold leading-snug tracking-[-0.02em] text-white/85">{it.text}</p>
        <p className="mt-4 flex items-center gap-1.5 text-xs text-[#8db2ff]"><Pencil size={13} /> Start this story</p>
      </Link>
    );
  const t = it.t;
  return (
    <Link href={`/stories/${t.slug}`} className="block rounded-[18px] border border-white/8 bg-[#0b0b0e] p-5 transition-colors hover:border-white/20">
      <div className="flex items-center gap-2 text-xs text-white/50">
        <Avatar name={t.author.name} color={t.author.avatar} size={20} />
        <span className="truncate">{t.author.name}</span>
      </div>
      <p className="mt-3 text-[17px] font-semibold leading-snug tracking-[-0.02em]">{t.title}</p>
      <p className="mt-1.5 line-clamp-2 text-sm text-white/50">{t.hook}</p>
      <div className="mt-4 flex gap-4 text-xs text-white/45 tabular-nums">
        <span className="flex items-center gap-1"><ChevronUp size={14} /> {t.votes}</span>
        <span className="flex items-center gap-1"><MessageCircle size={13} /> {t.comments}</span>
      </div>
    </Link>
  );
}

function Column({ items, dur, reverse }: { items: Item[]; dur: number; reverse?: boolean }) {
  const still = useReducedMotion();
  return (
    <div className="relative h-full overflow-hidden">
      <motion.div
        className="flex flex-col gap-3"
        animate={still ? undefined : { y: reverse ? ["-50%", "0%"] : ["0%", "-50%"] }}
        transition={{ duration: dur, ease: "linear", repeat: Infinity }}
      >
        {[...items, ...items].map((it, i) => <Tile key={i} it={it} />)}
      </motion.div>
    </div>
  );
}

/** Typed line that cycles through story openers. */
function Typed() {
  const [i, setI] = useState(0);
  const [n, setN] = useState(0);
  const line = PROMPTS[i % PROMPTS.length];
  useEffect(() => {
    const done = n >= line.length;
    const t = setTimeout(() => (done ? (setN(0), setI((x) => x + 1)) : setN(n + 1)), done ? 2200 : 38);
    return () => clearTimeout(t);
  }, [n, line]);
  return (
    <span className="text-white/85">
      &ldquo;{line.slice(0, n)}
      <span className="ml-0.5 inline-block h-[1em] w-[2px] translate-y-[0.15em] animate-pulse bg-accent" />&rdquo;
    </span>
  );
}

export function TalesBand({ tales, week }: { tales: TaleCard[]; week: number }) {
  const prompts: Item[] = PROMPTS.map((text) => ({ kind: "prompt", text }));
  const real: Item[] = tales.map((t) => ({ kind: "tale", t }));
  // interleave real stories with prompts so the columns always have enough to drift
  const mixed: Item[] = [];
  for (let k = 0; k < Math.max(real.length, prompts.length); k++) {
    if (real[k]) mixed.push(real[k]);
    if (prompts[k] && (real.length < 6 || k % 2)) mixed.push(prompts[k]);
  }
  const a = mixed.filter((_, k) => k % 2 === 0);
  const b = mixed.filter((_, k) => k % 2 === 1);
  return (
    <section className="px-page mt-24">
      <div className="relative overflow-hidden rounded-[28px] border border-white/8 bg-[#070709]">
        <div aria-hidden className="pointer-events-none absolute -left-40 -top-40 size-[560px] rounded-full bg-[radial-gradient(closest-side,rgba(0,87,255,0.3),transparent)]" style={{ animation: "breathe 10s ease-in-out infinite" }} />
        <div className="relative grid lg:grid-cols-[1.05fr_1fr]">
          <div className="flex flex-col justify-center p-8 sm:p-12 lg:p-16">
            <motion.p initial={{ opacity: 0, y: 10 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} className="eyebrow">
              Share Your Story{week > 0 ? ` · ${week} new this week` : ""}
            </motion.p>
            <motion.h2 initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: 0.05 }} className="mt-4 text-balance text-[clamp(2.2rem,4.6vw,3.8rem)] font-semibold leading-[0.98] tracking-[-0.05em]">
              Your life could be <span className="text-white/40">the next series.</span>
            </motion.h2>
            <p className="mt-6 min-h-[3.2em] text-lg leading-relaxed sm:text-xl"><Typed /></p>
            <p className="mt-4 max-w-md text-[15px] leading-relaxed text-white/56">Share a true story, let people vote, and if we make it into a series, you earn a share of what it makes. Every month.</p>
            <div className="mt-8 flex flex-wrap gap-2.5">
              <Link href="/stories/new" className="btn btn-brand gap-2"><Pencil size={18} /> Share your story</Link>
              <Link href="/stories" className="btn btn-glass gap-2">Read stories <ArrowRight size={17} /></Link>
            </div>
          </div>
          <div className="relative hidden h-[560px] grid-cols-2 gap-3 px-6 sm:grid lg:pr-10" aria-label="Stories from the community">
            <Column items={a} dur={38} />
            <Column items={b} dur={46} reverse />
            <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-[#070709] to-transparent" />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#070709] to-transparent" />
          </div>
        </div>
      </div>
    </section>
  );
}
