"use client";
import Image from "next/image";
import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { cn } from "@/lib/utils";
import type { Story } from "./types";
import { StoryViewer } from "./viewer";

const SEEN_KEY = "flz_stories_seen";
// unwatched ring: Flimzo blue sweep with a soft glow
const RING = { background: "conic-gradient(from 210deg, #0057ff, #6b9bff, #7dd3fc, #2a6dff, #0057ff)", boxShadow: "0 0 24px -6px rgba(0, 87, 255, 0.55)" };

export function ago(iso: string) {
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  return m < 1 ? "now" : m < 60 ? `${m}m` : `${Math.floor(m / 60)}h`;
}

export const remote = (src: string) => !/^\/|picsum\.photos|supabase\.co|image\.mux\.com/.test(src);

/** The row of daily story bubbles. A blue ring means not watched yet. */
export function Stories({ stories }: { stories: Story[] }) {
  const [seen, setSeen] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<{ list: Story[]; start: number } | null>(null);
  const [left, setLeft] = useState("");

  useEffect(() => {
    try {
      const ids = new Set(stories.map((s) => s.id));
      const saved = (JSON.parse(localStorage.getItem(SEEN_KEY) ?? "[]") as string[]).filter((id) => ids.has(id));
      setSeen(new Set(saved));
    } catch {}
    const tick = () => {
      const now = new Date();
      const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
      const h = Math.floor((next - +now) / 3600000);
      const m = Math.floor(((next - +now) % 3600000) / 60000);
      setLeft(h > 0 ? `${h}h ${m}m` : `${m}m`);
    };
    tick();
    const t = setInterval(tick, 30000);
    return () => clearInterval(t);
  }, [stories]);

  const markSeen = (id: string) =>
    setSeen((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev).add(id);
      try {
        localStorage.setItem(SEEN_KEY, JSON.stringify([...next]));
      } catch {}
      return next;
    });

  if (!stories.length) return null;
  // unwatched first, in posting order
  const order = stories.map((s, i) => i).sort((a, b) => Number(seen.has(stories[a].id)) - Number(seen.has(stories[b].id)));

  return (
    <motion.section
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
      className="relative mt-8"
      aria-label="Today's stories"
      data-testid="stories"
    >
      <div className="px-page flex items-baseline justify-between gap-4">
        <h2 className="text-[1.2rem] font-semibold tracking-[-0.02em] sm:text-[1.375rem]">Today on Flimzo</h2>
        {left && <p className="text-xs text-white/40" suppressHydrationWarning>New stories in {left}</p>}
      </div>
      <div className="no-scrollbar px-page mt-3 flex gap-3.5 overflow-x-auto pb-1 pt-1 sm:gap-5">
        {order.map((i) => {
          const s = stories[i];
          const watched = seen.has(s.id);
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setOpen({ list: order.map((k) => stories[k]), start: order.indexOf(i) })}
              className="group flex w-[76px] shrink-0 flex-col items-center gap-2 sm:w-[88px]"
              aria-label={`${s.label}${watched ? ", watched" : ""}`}
            >
              <span
                className={cn("relative grid size-[76px] place-items-center rounded-full p-[2.5px] transition duration-300 group-hover:scale-[1.04] sm:size-[88px]", watched && "bg-white/15")}
                style={watched ? undefined : RING}
              >
                <span className="relative block size-full overflow-hidden rounded-full border-[3px] border-black bg-ink-3">
                  <Image src={s.cover} alt="" fill sizes="88px" unoptimized={remote(s.cover)} className="object-cover transition duration-500 group-hover:scale-110" />
                </span>
              </span>
              <span className={cn("w-full truncate text-center text-[12px] font-medium leading-tight", watched ? "text-white/45" : "text-white/85")}>{s.label}</span>
            </button>
          );
        })}
      </div>
      {open && (
        <StoryViewer
          stories={open.list}
          start={open.start}
          onSeen={markSeen}
          onClose={() => setOpen(null)}
        />
      )}
    </motion.section>
  );
}
