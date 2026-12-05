"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { motion } from "motion/react";
import { ChevronLeft, ChevronRight, Play } from "@/components/icons";
import { TitleArt } from "./title-art";
import { Poster } from "../poster";
import { Bug } from "../logo";
import type { CardItem } from "./types";

const DURATION = 7000;

/** Hero carousel: wide rounded slides, neighbours peek in dimmed, slow push-in on the active one. */
export function Showcase({ slides }: { slides: CardItem[] }) {
  const n = slides.length;
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const go = useCallback((d: number) => setI((x) => (x + d + n) % n), [n]);
  useEffect(() => {
    if (paused || n < 2) return;
    const t = setTimeout(() => go(1), DURATION);
    return () => clearTimeout(t);
  }, [go, paused, i, n]);
  if (!n) return <ShowcaseEmpty />;

  return (
    <section className="group/hero relative overflow-hidden pt-3" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      {/* Ambient light: the active story's color spills into the page */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-0">
        {slides.map((s, k) => (
          <div
            key={s.slug}
            className="absolute left-1/2 top-[10%] h-[90%] w-[80vw] -translate-x-1/2 rounded-full blur-[90px] transition-opacity duration-[1400ms]"
            style={{ opacity: k === i ? 0.32 : 0, background: `radial-gradient(closest-side, ${s.accent}, transparent)` }}
          />
        ))}
      </div>
      <div className="relative h-[min(118vw,560px)] w-full sm:h-[clamp(300px,36vw,640px)]">
        {slides.map((s, k) => {
          let off = k - i;
          if (off > n / 2) off -= n;
          if (off < -n / 2) off += n;
          const near = Math.abs(off) <= 1;
          const active = off === 0;
          return (
            <motion.div
              key={s.slug}
              className="absolute left-1/2 top-0 h-full w-[84vw] sm:w-[64vw]"
              initial={false}
              animate={{ x: `calc(-50% + ${off} * (100% + 12px))`, scale: active ? 1 : 0.94, opacity: Math.abs(off) <= 2 ? 1 : 0 }}
              transition={{ type: "spring", stiffness: 90, damping: 20, mass: 1 }}
              style={{ zIndex: active ? 2 : 1, pointerEvents: near ? "auto" : "none" }}
              drag={active && n > 1 ? "x" : false}
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.15}
              onDragEnd={(_, info) => (info.offset.x < -70 ? go(1) : info.offset.x > 70 ? go(-1) : null)}
              onClick={() => !active && go(off)}
            >
              <div className="relative size-full overflow-hidden rounded-[22px] bg-ink-3 sm:rounded-[24px]">
                <motion.div className="absolute inset-0" animate={{ scale: active ? 1.06 : 1 }} transition={{ duration: active ? DURATION / 1000 + 1 : 0.8, ease: "linear" }}>
                  {/* Vertical art on phones, wide art from tablet up */}
                  <Poster src={s.poster} title={s.title} accent={s.accent} showTitle={false} className="absolute inset-0 sm:hidden" sizes="85vw" priority={k < 2} />
                  <Poster src={s.backdrop} title={s.title} accent={s.accent} showTitle={false} className="absolute inset-0 hidden sm:block" sizes="64vw" priority={k < 3} />
                </motion.div>
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent" />
                <div className="absolute inset-0 bg-gradient-to-r from-black/60 via-transparent to-transparent" />
                <motion.div className="absolute inset-0 bg-black" animate={{ opacity: active ? 0 : 0.6 }} transition={{ duration: 0.8 }} />
                <Bug className="absolute right-5 top-0 sm:right-7" />

                <div className="absolute inset-x-5 bottom-5 sm:inset-x-9 sm:bottom-9">
                  {s.tags.length > 0 && <div className="mb-3 flex gap-1.5">{s.tags.map((t) => <span key={t} className="tag">{t}</span>)}</div>}
                  <TitleArt title={s.title} logo={s.logo} className="max-w-[80%] text-balance text-[clamp(2.1rem,4.4vw,4.5rem)] font-semibold uppercase leading-[0.9] tracking-[-0.035em]" />
                  <motion.div initial={false} animate={{ opacity: active ? 1 : 0, y: active ? 0 : 10 }} transition={{ duration: 0.5, delay: active ? 0.25 : 0 }}>
                    <p className="mt-3 hidden max-w-lg text-[15px] leading-snug text-white/78 sm:block">{s.tagline}</p>
                    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[15px] font-medium text-white/90">
                      {s.match && <span className="rating">{s.match}% match</span>}
                      <span>{s.year}</span>
                      <span>{s.genre}</span>
                      <span>{s.episodes} episodes</span>
                      <span className="hidden rounded border border-white/30 px-1.5 text-xs leading-5 sm:inline">{s.maturity}</span>
                    </div>
                    <div className="mt-5 flex gap-2">
                      <Link href={`/watch/${s.slug}/1`} className="btn btn-brand flex-1 gap-2 px-6 sm:flex-none"><Play size={17} fill="currentColor" /> Watch free</Link>
                      <Link href={`/series/${s.slug}`} className="btn btn-glass px-5">Details</Link>
                    </div>
                  </motion.div>
                </div>
              </div>
            </motion.div>
          );
        })}
        <button onClick={() => go(-1)} aria-label="Previous" className="absolute inset-y-0 left-0 z-10 hidden w-[17vw] place-items-center opacity-0 transition group-hover/hero:opacity-100 sm:grid">
          <span className="grid size-12 place-items-center rounded-full bg-black/50 backdrop-blur"><ChevronLeft size={22} /></span>
        </button>
        <button onClick={() => go(1)} aria-label="Next" className="absolute inset-y-0 right-0 z-10 hidden w-[17vw] place-items-center opacity-0 transition group-hover/hero:opacity-100 sm:grid">
          <span className="grid size-12 place-items-center rounded-full bg-black/50 backdrop-blur"><ChevronRight size={22} /></span>
        </button>
      </div>
      {/* Autoplay progress */}
      <div className="mx-auto mt-4 flex w-[84vw] gap-1.5 sm:w-[64vw]">
        {slides.map((s, k) => (
          <button key={s.slug} onClick={() => setI(k)} aria-label={s.title} className="relative h-[3px] flex-1 overflow-hidden rounded-full bg-white/12">
            {k < i && <span className="absolute inset-0 bg-white/50" />}
            {k === i && (
              <motion.span key={`${i}-${paused}`} className="absolute inset-y-0 left-0 bg-accent" initial={{ width: paused ? "100%" : "0%" }} animate={{ width: "100%" }} transition={{ duration: paused ? 0 : DURATION / 1000, ease: "linear" }} />
            )}
          </button>
        ))}
      </div>
    </section>
  );
}

/** Shown before any series is published: a calm brand hero instead of an empty carousel. */
function ShowcaseEmpty() {
  return (
    <section className="relative overflow-hidden pt-3">
      <div aria-hidden className="pointer-events-none absolute left-1/2 top-[10%] h-[90%] w-[80vw] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(0,87,255,0.35),transparent)] blur-[90px]" />
      <div className="relative mx-auto h-[min(118vw,560px)] w-[84vw] overflow-hidden rounded-[22px] bg-ink-3 sm:h-[clamp(300px,36vw,640px)] sm:w-[64vw] sm:rounded-[24px]">
        <video src="/samples/clip-2.mp4" autoPlay muted loop playsInline aria-hidden className="absolute inset-0 size-full object-cover opacity-70" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-r from-black/70 via-transparent to-transparent" />
        <Bug className="absolute right-5 top-0 sm:right-7" />
        <div className="absolute inset-x-5 bottom-5 sm:inset-x-9 sm:bottom-9">
          <span className="tag">Premiering soon</span>
          <h1 className="mt-3 max-w-[85%] text-balance text-[clamp(2.1rem,4.4vw,4.5rem)] font-semibold uppercase leading-[0.9] tracking-[-0.035em]">Series made for your phone</h1>
          <p className="mt-3 max-w-lg text-[15px] leading-snug text-white/78">90-second episodes, every one ending on a cliffhanger. The first series are on their way.</p>
          <div className="mt-5 flex gap-2">
            <Link href="/stories/new" className="btn btn-brand flex-1 gap-2 px-6 sm:flex-none">Share your story</Link>
            <Link href="/pricing" className="btn btn-glass px-5">See plans</Link>
          </div>
        </div>
      </div>
    </section>
  );
}
