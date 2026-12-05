"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { Check, Play, Plus } from "@/components/icons";
import { Poster } from "../poster";
import { toggleList } from "@/lib/actions";
import { cn } from "@/lib/utils";
import type { CardItem } from "./types";

const HOVER_DELAY = 420;

/** Landscape card. On desktop hover it grows into a preview with actions. */
export function Card({ it, tall, className }: { it: CardItem; tall?: boolean; className?: string }) {
  const ref = useRef<HTMLAnchorElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const href = it.episode ? `/watch/${it.slug}/${it.episode}` : `/series/${it.slug}`;

  const enter = () => {
    if (!window.matchMedia("(hover: hover) and (min-width: 1024px)").matches) return;
    timer.current = setTimeout(() => ref.current && setRect(ref.current.getBoundingClientRect()), HOVER_DELAY);
  };
  const leave = () => clearTimeout(timer.current);
  useEffect(() => {
    if (!rect) return;
    const close = () => setRect(null);
    window.addEventListener("scroll", close, { passive: true });
    return () => window.removeEventListener("scroll", close);
  }, [rect]);

  return (
    <>
      <Link ref={ref} href={href} onMouseEnter={enter} onMouseLeave={leave} className={cn("group/card relative block shrink-0 snap-start", tall ? "w-[38vw] sm:w-[clamp(150px,15vw,230px)]" : "w-[38vw] sm:w-[clamp(240px,19vw,320px)]", className)}>
        <div className="relative overflow-hidden rounded-[12px] bg-ink-3 transition-transform duration-300 ease-out group-active/card:scale-[0.98]">
          {tall ? (
            <Poster src={it.poster} title={it.title} accent={it.accent} showTitle={false} className="aspect-[2/3]" sizes="(max-width: 640px) 40vw, 230px" />
          ) : (
            <>
              {/* Phones get vertical posters; wider screens get 16:9 art */}
              <Poster src={it.poster} title={it.title} accent={it.accent} showTitle={false} className="aspect-[2/3] sm:hidden" sizes="40vw" />
              <Poster src={it.backdrop} title={it.title} accent={it.accent} showTitle={false} className="hidden aspect-video sm:block" sizes="320px" />
            </>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/5 to-transparent" />
          {it.tags.length > 0 && (
            <div className="absolute left-2 top-2 flex flex-wrap gap-1 [&>.tag]:max-sm:h-5 [&>.tag]:max-sm:text-[9px]">
              {it.tags.slice(0, 2).map((t) => <span key={t} className="tag">{t}</span>)}
            </div>
          )}
          <p className={cn("absolute inset-x-2.5 bottom-2.5 line-clamp-3 text-[0.8rem] font-semibold uppercase leading-[1.02] tracking-[-0.01em] drop-shadow-[0_2px_10px_rgba(0,0,0,0.7)] sm:inset-x-3", tall ? "sm:text-[0.95rem]" : "sm:text-[1.05rem]")}>{it.title}</p>
          {it.progress !== undefined && (
            <div className="absolute inset-x-0 bottom-0 h-[3px] bg-white/20">
              <div className="h-full bg-accent" style={{ width: `${Math.max(4, it.progress * 100)}%` }} />
            </div>
          )}
        </div>
        {it.episode && <p className="mt-2 text-sm text-white/56">Episode {it.episode}</p>}
      </Link>
      {typeof document !== "undefined" && createPortal(<AnimatePresence>{rect && <Preview key={it.slug} it={it} rect={rect} href={href} onClose={() => setRect(null)} />}</AnimatePresence>, document.body)}
    </>
  );
}

function Preview({ it, rect, href, onClose }: { it: CardItem; rect: DOMRect; href: string; onClose: () => void }) {
  const router = useRouter();
  const [inList, setInList] = useState<boolean | null>(null);
  const W = Math.max(rect.width * 1.32, 340);
  const left = Math.min(Math.max(12, rect.left + rect.width / 2 - W / 2), window.innerWidth - W - 12);
  const top = rect.top + rect.height / 2 - (W * 9) / 16 / 2;
  return (
    <motion.div
      initial={{ opacity: 0, scale: rect.width / W }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: rect.width / W }}
      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
      onMouseLeave={onClose}
      style={{ left, top, width: W, transformOrigin: `${rect.left + rect.width / 2 - left}px ${(W * 9) / 16 / 2}px` }}
      className="fixed z-[70] overflow-hidden rounded-[14px] bg-ink-3 shadow-[0_30px_80px_-10px_rgba(0,0,0,0.9)]"
    >
      <Link href={href} className="relative block">
        <Poster src={it.backdrop} title={it.title} accent={it.accent} showTitle={false} className="aspect-video" sizes="460px" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink-3 via-transparent to-transparent" />
        <div className="absolute left-2.5 top-2.5 flex gap-1">{it.tags.slice(0, 2).map((t) => <span key={t} className="tag">{t}</span>)}</div>
        <p className="absolute inset-x-4 bottom-2 text-xl font-semibold uppercase leading-none tracking-[-0.01em]">{it.title}</p>
      </Link>
      <div className="space-y-3 p-4 pt-2">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px] font-medium text-white/78">
          {it.match && <span className="rating">{it.match}% match</span>}
          <span>{it.year}</span>
          <span>{it.genre}</span>
          <span>{it.episodes} episodes</span>
          <span className="rounded border border-white/25 px-1 text-[11px] leading-4">{it.maturity}</span>
        </div>
        {it.tagline && <p className="line-clamp-2 text-[13px] leading-snug text-white/56">{it.tagline}</p>}
        <div className="flex gap-2">
          <Link href={href} className="btn btn-brand btn-sm h-9 flex-1 gap-1.5 text-sm">
            <Play size={15} fill="currentColor" /> {it.episode ? `Resume episode ${it.episode}` : "Watch"}
          </Link>
          <button
            onClick={async () => {
              const r = await toggleList(it.id);
              if (!r.ok) return r.needLogin ? router.push(`/login?next=/series/${it.slug}`) : undefined;
              setInList(r.inList);
            }}
            className="btn btn-round size-9"
            aria-label={inList ? "Remove from My List" : "Add to My List"}
          >
            {inList ? <Check size={17} /> : <Plus size={17} />}
          </button>
        </div>
      </div>
    </motion.div>
  );
}
