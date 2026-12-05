"use client";
import Image from "next/image";
import Link from "next/link";
import { createPortal } from "react-dom";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Bell, Check, ChevronLeft, ChevronRight, Pause, Play, Volume2, VolumeX, X } from "@/components/icons";
import { cn } from "@/lib/utils";
import { voteStory } from "@/lib/story-actions";
import { toggleReminder } from "@/lib/actions";
import type { Story, StoryFrame } from "./types";
import { ago, remote } from "./stories";

const DURATION: Record<StoryFrame["kind"], number> = { art: 6000, quote: 6500, clip: 15000, poll: 10000, quiz: 10000, countdown: 7000, mood: 7000 };

/** Full-screen story player: tap right/left to move, hold to pause, swipe down to close, swipe sideways to change story. */
export function StoryViewer({ stories, start, onSeen, onClose }: { stories: Story[]; start: number; onSeen: (id: string) => void; onClose: () => void }) {
  const [si, setSi] = useState(start);
  const [fi, setFi] = useState(0);
  const [progress, setProgress] = useState(0);
  const [held, setHeld] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const [muted, setMuted] = useState(true);
  const [dir, setDir] = useState(1);
  const [mounted, setMounted] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const elapsed = useRef(0);

  const story = stories[si];
  const frame = story.frames[fi];
  const paused = held || hidden || userPaused;

  useEffect(() => setMounted(true), []);
  useEffect(() => onSeen(story.id), [story.id, onSeen]);

  const goStory = useCallback(
    (d: number) => {
      const n = si + d;
      if (n < 0) return setFi(0);
      if (n >= stories.length) return onClose();
      setDir(d);
      setSi(n);
      setFi(0);
    },
    [si, stories.length, onClose],
  );
  const next = useCallback(() => (fi + 1 < story.frames.length ? setFi(fi + 1) : goStory(1)), [fi, story.frames.length, goStory]);
  const prev = useCallback(() => (fi > 0 ? setFi(fi - 1) : goStory(-1)), [fi, goStory]);

  // restart the clock on every frame
  useEffect(() => {
    elapsed.current = 0;
    setProgress(0);
  }, [si, fi]);

  // timed frames (clips follow the video instead)
  useEffect(() => {
    if (frame.kind === "clip" || paused) return;
    let raf = 0;
    let last = performance.now();
    const total = DURATION[frame.kind];
    const loop = (t: number) => {
      elapsed.current += t - last;
      last = t;
      const p = Math.min(1, elapsed.current / total);
      setProgress(p);
      if (p >= 1) return next();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [frame, paused, next]);

  // clip frames: play/pause with the viewer
  useEffect(() => {
    const v = videoRef.current;
    if (!v || frame.kind !== "clip") return;
    if (paused) v.pause();
    else v.play().catch(() => {});
  }, [paused, frame, si, fi]);

  // pause when the tab is in the background; lock page scroll; keyboard
  useEffect(() => {
    const vis = () => setHidden(document.hidden);
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight") next();
      else if (e.key === "ArrowLeft") prev();
      else if (e.key === " ") {
        e.preventDefault();
        setUserPaused((p) => !p);
      }
    };
    document.addEventListener("visibilitychange", vis);
    window.addEventListener("keydown", key);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("visibilitychange", vis);
      window.removeEventListener("keydown", key);
      document.body.style.overflow = overflow;
    };
  }, [next, prev, onClose]);

  // gestures: tap, hold, swipe
  const touch = useRef<{ x: number; y: number; t: number; hold: ReturnType<typeof setTimeout> } | null>(null);
  const [drag, setDrag] = useState({ x: 0, y: 0 });
  const onDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest("[data-story-ui]")) return;
    const hold = setTimeout(() => setHeld(true), 180);
    touch.current = { x: e.clientX, y: e.clientY, t: Date.now(), hold };
  };
  const onMove = (e: React.PointerEvent) => {
    const t = touch.current;
    if (!t) return;
    const dx = e.clientX - t.x;
    const dy = e.clientY - t.y;
    if (Math.abs(dx) > 8 || Math.abs(dy) > 8) clearTimeout(t.hold);
    setDrag({ x: Math.abs(dx) > Math.abs(dy) ? dx : 0, y: dy > 0 && Math.abs(dy) > Math.abs(dx) ? dy : 0 });
  };
  const onUp = (e: React.PointerEvent) => {
    const t = touch.current;
    touch.current = null;
    if (!t) return;
    clearTimeout(t.hold);
    const dx = e.clientX - t.x;
    const dy = e.clientY - t.y;
    const wasHold = held || Date.now() - t.t > 250;
    setHeld(false);
    setDrag({ x: 0, y: 0 });
    if (dy > 90 && Math.abs(dy) > Math.abs(dx)) return onClose();
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)) return goStory(dx < 0 ? 1 : -1);
    if (wasHold || Math.abs(dx) > 10 || Math.abs(dy) > 10) return;
    const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
    if (e.clientX - box.left < box.width * 0.3) prev();
    else next();
  };

  if (!mounted) return null;
  return createPortal(
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/95 backdrop-blur-xl"
      role="dialog"
      aria-modal="true"
      aria-label={`Story: ${story.label}`}
      data-testid="story-viewer"
    >
      {/* blurred art behind the card on wide screens */}
      <div className="pointer-events-none absolute inset-0 hidden overflow-hidden opacity-40 sm:block">
        <Image src={story.cover} alt="" fill sizes="100vw" unoptimized={remote(story.cover)} className="scale-110 object-cover blur-3xl" />
      </div>
      <button type="button" onClick={onClose} aria-label="Close stories" className="absolute right-5 top-5 z-10 hidden size-11 place-items-center rounded-full bg-white/10 text-white transition hover:bg-white/20 sm:grid">
        <X size={22} />
      </button>
      {si > 0 && (
        <button type="button" onClick={() => goStory(-1)} aria-label="Previous story" className="absolute left-[max(1rem,calc(50%-min(46dvh,260px)-4.5rem))] z-10 hidden size-12 place-items-center rounded-full bg-white/10 transition hover:bg-white/20 sm:grid">
          <ChevronLeft size={24} />
        </button>
      )}
      {si < stories.length - 1 && (
        <button type="button" onClick={() => goStory(1)} aria-label="Next story" className="absolute right-[max(1rem,calc(50%-min(46dvh,260px)-4.5rem))] z-10 hidden size-12 place-items-center rounded-full bg-white/10 transition hover:bg-white/20 sm:grid">
          <ChevronRight size={24} />
        </button>
      )}

      <AnimatePresence mode="popLayout" custom={dir} initial={false}>
        <motion.div
          key={story.id}
          custom={dir}
          initial={{ opacity: 0, x: dir * 80, scale: 0.96 }}
          animate={{ opacity: 1 - drag.y / 600, x: drag.x * 0.4, y: drag.y, scale: 1 - drag.y / 2000 }}
          exit={{ opacity: 0, x: -dir * 80, scale: 0.96 }}
          transition={{ type: "spring", stiffness: 260, damping: 30 }}
          className="relative h-dvh w-full touch-none select-none overflow-hidden bg-ink-2 sm:h-[min(92dvh,920px)] sm:w-auto sm:aspect-[9/16] sm:rounded-[22px] sm:shadow-[0_40px_120px_-20px_rgba(0,0,0,0.9)]"
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={() => {
            if (touch.current) clearTimeout(touch.current.hold);
            touch.current = null;
            setHeld(false);
            setDrag({ x: 0, y: 0 });
          }}
          onContextMenu={(e) => e.preventDefault()}
        >
          <Frame
            key={`${story.id}-${fi}`}
            frame={frame}
            muted={muted}
            videoRef={videoRef}
            onClipTime={(p) => setProgress(p)}
            onClipEnd={next}
          />

          {/* top: progress, who, time, controls */}
          <div className="pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-black/70 to-transparent px-3 pb-10 pt-[max(0.75rem,env(safe-area-inset-top))]">
            <div className="flex gap-1">
              {story.frames.map((_, k) => (
                <div key={k} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/25">
                  <div className="h-full rounded-full bg-white" style={{ width: `${k < fi ? 100 : k === fi ? progress * 100 : 0}%` }} />
                </div>
              ))}
            </div>
            <div className="mt-3 flex items-center gap-2.5">
              <span className="grid size-8 place-items-center rounded-full bg-violet text-[15px] font-bold tracking-[-0.06em]">f</span>
              <p className="text-[14px] font-semibold">flimza</p>
              <p className="text-[13px] text-white/70">{story.label}</p>
              <p className="text-[13px] text-white/45" suppressHydrationWarning>{ago(story.postedAt)}</p>
              <div className="pointer-events-auto ml-auto flex items-center gap-1" data-story-ui>
                {frame.kind === "clip" && (
                  <button type="button" onClick={() => setMuted((m) => !m)} aria-label={muted ? "Turn sound on" : "Turn sound off"} className="grid size-9 place-items-center rounded-full hover:bg-white/10">
                    {muted ? <VolumeX size={20} /> : <Volume2 size={20} />}
                  </button>
                )}
                <button type="button" onClick={() => setUserPaused((p) => !p)} aria-label={userPaused ? "Play" : "Pause"} className="grid size-9 place-items-center rounded-full hover:bg-white/10">
                  {userPaused ? <Play size={18} weight="fill" /> : <Pause size={18} weight="fill" />}
                </button>
                <button type="button" onClick={onClose} aria-label="Close" className="grid size-9 place-items-center rounded-full hover:bg-white/10 sm:hidden">
                  <X size={22} />
                </button>
              </div>
            </div>
          </div>

          {/* bottom call to action */}
          {story.cta && (
            <div className="absolute inset-x-0 bottom-0 flex justify-center px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]" data-story-ui>
              <Link href={story.cta.href} onClick={onClose} className="btn btn-brand h-12 w-full max-w-sm gap-2 rounded-full text-[15px]">
                {story.cta.label} <ArrowRight size={18} />
              </Link>
            </div>
          )}
          {held && <div className="pointer-events-none absolute inset-0 bg-black/10" />}
        </motion.div>
      </AnimatePresence>
    </motion.div>,
    document.body,
  );
}

function Art({ src, className, sizes = "(max-width: 640px) 100vw, 520px", drift }: { src: string; className?: string; sizes?: string; drift?: boolean }) {
  const img = <Image src={src} alt="" fill sizes={sizes} unoptimized={remote(src)} priority className={cn("object-cover", className)} />;
  // slow push-in on still frames
  return drift ? (
    <motion.div className="absolute inset-0" initial={{ scale: 1.02 }} animate={{ scale: 1.14 }} transition={{ duration: 9, ease: "easeOut" }}>
      {img}
    </motion.div>
  ) : (
    img
  );
}

function Frame({
  frame,
  muted,
  videoRef,
  onClipTime,
  onClipEnd,
}: {
  frame: StoryFrame;
  muted: boolean;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  onClipTime: (p: number) => void;
  onClipEnd: () => void;
}) {
  switch (frame.kind) {
    case "art":
      return (
        <div className="absolute inset-0">
          <Art src={frame.image} drift />
          <div className="absolute inset-0 bg-gradient-to-t from-black via-black/30 to-black/20" />
          <div className="absolute inset-x-6 bottom-28">
            {frame.big && (
              <motion.p initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }} className="mb-2 bg-gradient-to-b from-white to-white/40 bg-clip-text text-[7.5rem] font-semibold leading-[0.85] tracking-[-0.07em] text-transparent">
                {frame.big}
              </motion.p>
            )}
            <motion.p initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="eyebrow text-flame">{frame.eyebrow}</motion.p>
            <motion.h3 initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.18, duration: 0.6 }} className="mt-2 text-balance text-[2.4rem] font-semibold uppercase leading-[0.92] tracking-[-0.04em]">
              {frame.title}
            </motion.h3>
            {frame.text && (
              <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.35 }} className="mt-3 text-[15px] leading-snug text-white/75">
                {frame.text}
              </motion.p>
            )}
          </div>
        </div>
      );
    case "quote":
      return (
        <div className="absolute inset-0">
          <Art src={frame.image} className="scale-110 blur-md" />
          <div className="absolute inset-0 bg-black/65" />
          <div className="absolute inset-x-7 top-1/2 -translate-y-1/2">
            <p className="text-[5rem] font-semibold leading-none text-violet-2">&ldquo;</p>
            <motion.p initial={{ opacity: 0, y: 20, filter: "blur(8px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} transition={{ duration: 0.9 }} className="-mt-6 text-balance text-[2rem] font-semibold leading-[1.08] tracking-[-0.03em]">
              {frame.quote}
            </motion.p>
            <p className="mt-5 text-sm font-medium uppercase tracking-[0.14em] text-white/55">{frame.title}</p>
          </div>
        </div>
      );
    case "clip":
      return (
        <div className="absolute inset-0 bg-black">
          <video
            ref={videoRef}
            src={frame.video}
            poster={frame.poster}
            muted={muted}
            playsInline
            autoPlay
            preload="auto"
            className="absolute inset-0 size-full object-cover"
            onTimeUpdate={(e) => {
              const v = e.currentTarget;
              const total = Math.min(frame.maxSec, v.duration || frame.maxSec);
              onClipTime(Math.min(1, v.currentTime / total));
              if (v.currentTime >= total) onClipEnd();
            }}
            onEnded={onClipEnd}
            onError={onClipEnd}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent" />
          <div className="absolute inset-x-6 bottom-28">
            <p className="eyebrow text-flame">{frame.eyebrow}</p>
            <h3 className="mt-2 text-balance text-[2rem] font-semibold uppercase leading-[0.92] tracking-[-0.04em]">{frame.title}</h3>
          </div>
        </div>
      );
    case "poll":
      return <Poll frame={frame} />;
    case "quiz":
      return <Quiz frame={frame} />;
    case "countdown":
      return <Countdown frame={frame} />;
    case "mood":
      return (
        <div className="absolute inset-0 overflow-hidden bg-[radial-gradient(120%_80%_at_50%_0%,#0a1f4d,#000_70%)]">
          <div className="absolute inset-x-0 top-[16%] flex h-[46%] items-center justify-center">
            {frame.posters.map((p, k) => {
              const mid = (frame.posters.length - 1) / 2;
              const off = k - mid;
              return (
                <motion.div
                  key={p + k}
                  initial={{ opacity: 0, y: 60, rotate: 0 }}
                  animate={{ opacity: 1, y: Math.abs(off) * 14, rotate: off * 7 }}
                  transition={{ delay: 0.1 + k * 0.08, type: "spring", stiffness: 120, damping: 16 }}
                  className="relative -mx-5 aspect-[9/16] h-full overflow-hidden rounded-[14px] border border-white/10 shadow-2xl"
                  style={{ zIndex: 10 - Math.abs(Math.round(off)) }}
                >
                  <Art src={p} sizes="160px" />
                </motion.div>
              );
            })}
          </div>
          <div className="absolute inset-x-7 bottom-28">
            <p className="eyebrow text-flame">Mood of the day</p>
            <motion.h3 initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.4 }} className="mt-2 text-[3.4rem] font-semibold uppercase leading-[0.9] tracking-[-0.05em]">
              {frame.genre}
            </motion.h3>
            <p className="mt-3 text-[15px] text-white/70">{frame.line}</p>
          </div>
        </div>
      );
  }
}

function Poll({ frame }: { frame: Extract<StoryFrame, { kind: "poll" }> }) {
  const [mine, setMine] = useState(frame.mine);
  const [counts, setCounts] = useState(frame.counts);
  const [, start] = useTransition();
  const total = counts[0] + counts[1];
  const vote = (c: 0 | 1) => {
    if (mine !== null) return;
    setMine(c);
    setCounts((n) => (c === 0 ? [n[0] + 1, n[1]] : [n[0], n[1] + 1]));
    start(async () => {
      const r = await voteStory(frame.pollId, c);
      if (r.ok) setCounts(r.counts);
    });
  };
  return (
    <div className="absolute inset-0">
      <Art src={frame.image} drift />
      <div className="absolute inset-0 bg-black/55" />
      <div className="absolute inset-x-6 top-1/2 -translate-y-1/2" data-story-ui>
        <p className="eyebrow text-center text-flame">{frame.eyebrow}</p>
        <h3 className="mx-auto mt-3 max-w-xs text-balance text-center text-[1.9rem] font-semibold leading-[1.05] tracking-[-0.03em]">{frame.question}</h3>
        <div className="glass-strong mx-auto mt-6 max-w-sm space-y-2.5 rounded-[20px] p-3">
          {frame.options.map((o, k) => {
            const pct = total ? Math.round((counts[k] / total) * 100) : 0;
            return (
              <button
                key={o}
                type="button"
                onClick={() => vote(k as 0 | 1)}
                disabled={mine !== null}
                className={cn("relative h-14 w-full overflow-hidden rounded-[14px] bg-white/[0.07] px-4 text-left text-[15px] font-semibold transition", mine === null && "hover:bg-white/[0.14] active:scale-[0.98]")}
              >
                {mine !== null && (
                  <motion.span initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }} className={cn("absolute inset-y-0 left-0", mine === k ? "bg-violet" : "bg-white/15")} />
                )}
                <span className="relative flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2">{o} {mine === k && <Check size={16} weight="bold" />}</span>
                  {mine !== null && <span className="tabular-nums">{pct}%</span>}
                </span>
              </button>
            );
          })}
        </div>
        <p className="mt-3 text-center text-xs text-white/50">{mine === null ? "Tap to vote" : `${total.toLocaleString()} ${total === 1 ? "vote" : "votes"} today`}</p>
      </div>
    </div>
  );
}

function Quiz({ frame }: { frame: Extract<StoryFrame, { kind: "quiz" }> }) {
  const [pick, setPick] = useState<number | null>(null);
  const done = pick !== null;
  return (
    <div className="absolute inset-0">
      <motion.div className="absolute inset-0" initial={{ filter: "blur(28px)" }} animate={{ filter: done ? "blur(0px)" : "blur(14px)" }} transition={{ duration: done ? 0.6 : 8 }}>
        <Art src={frame.image} className="scale-110" />
      </motion.div>
      <div className={cn("absolute inset-0 transition duration-700", done ? "bg-gradient-to-t from-black/90 via-black/20 to-transparent" : "bg-black/45")} />
      <div className="absolute inset-x-6 bottom-28" data-story-ui>
        <p className="eyebrow text-flame">Guess the series</p>
        <h3 className="mt-2 text-[1.9rem] font-semibold leading-[1.05] tracking-[-0.03em]">{done ? (pick === frame.answer ? "You got it." : "Not quite.") : frame.question}</h3>
        <div className="mt-5 space-y-2">
          {frame.options.map((o, k) => (
            <button
              key={o}
              type="button"
              disabled={done}
              onClick={() => setPick(k)}
              className={cn(
                "glass flex h-12 w-full items-center justify-between rounded-[14px] px-4 text-left text-[15px] font-semibold transition",
                !done && "hover:bg-white/[0.14] active:scale-[0.98]",
                done && k === frame.answer && "!bg-emerald-500/85 text-white",
                done && k === pick && k !== frame.answer && "!bg-rose-500/80 text-white",
                done && k !== pick && k !== frame.answer && "opacity-50",
              )}
            >
              {o}
              {done && k === frame.answer && <Check size={18} weight="bold" />}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function Countdown({ frame }: { frame: Extract<StoryFrame, { kind: "countdown" }> }) {
  const [now, setNow] = useState(() => Date.now());
  const [on, setOn] = useState(false);
  const [note, setNote] = useState("");
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, Date.parse(frame.releaseAt) - now);
  const parts = [
    [Math.floor(left / 86400000), "days"],
    [Math.floor((left % 86400000) / 3600000), "hrs"],
    [Math.floor((left % 3600000) / 60000), "min"],
    [Math.floor((left % 60000) / 1000), "sec"],
  ] as const;
  const remind = async () => {
    const r = await toggleReminder(frame.seriesId);
    if (r.ok) setOn(r.on);
    else setNote(r.error);
  };
  return (
    <div className="absolute inset-0">
      <Art src={frame.image} drift />
      <div className="absolute inset-0 bg-gradient-to-t from-black via-black/50 to-black/30" />
      <div className="absolute inset-x-6 top-1/2 -translate-y-1/2 text-center" data-story-ui>
        <p className="eyebrow text-flame">Premieres in</p>
        <div className="mt-4 flex justify-center gap-2">
          {parts.map(([n, l]) => (
            <div key={l} className="glass-strong w-[4.4rem] rounded-[16px] py-3">
              <p className="text-[2rem] font-semibold tabular-nums leading-none tracking-[-0.04em]">{String(n).padStart(2, "0")}</p>
              <p className="mt-1.5 text-[11px] uppercase tracking-[0.12em] text-white/50">{l}</p>
            </div>
          ))}
        </div>
        <h3 className="mt-6 text-balance text-[2rem] font-semibold uppercase leading-[0.92] tracking-[-0.04em]">{frame.title}</h3>
        <button type="button" onClick={remind} className={cn("btn mt-5 h-11 gap-2 rounded-full px-6", on ? "btn-glass" : "bg-white text-black hover:bg-white/90")}>
          {on ? <Check size={18} /> : <Bell size={18} />} {on ? "We'll remind you" : "Remind me"}
        </button>
        {note && (
          <p className="mt-3 text-sm text-white/70">
            {note}. <Link href="/login" className="font-semibold underline">Log in</Link>
          </p>
        )}
      </div>
    </div>
  );
}
