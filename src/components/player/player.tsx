"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowLeft, Heart, MessageCircle, Share2, LayoutGrid, Plus, Check, Volume2, VolumeX, Play, Lock, Coins, Crown, ChevronUp, ChevronDown, X, Loader2, Subtitles,
} from "@/components/icons";
import { Poster } from "../poster";
import { Comments } from "../social/comments";
import { track } from "../analytics";
import { saveProgress, toggleLike, toggleList, unlock } from "@/lib/actions";
import { cn, formatDuration, money } from "@/lib/utils";
import type { Product } from "@/lib/products";
import { languageName, pickTrack, type SubtitleChoice, type SubtitleTrack } from "@/lib/languages";
import { SubtitleLine, SubtitlesSheet, useSubtitleChoice } from "./subtitles";

export type FeedEpisode = {
  id: string;
  number: number;
  title: string;
  durationSec: number;
  videoUrl: string | null;
  subtitles: SubtitleTrack[];
  open: boolean;
  done: boolean;
  resumeAt: number;
  likes: number;
  comments: number;
  liked: boolean;
};

type Series = { id: string; slug: string; title: string; backdrop: string; poster: string; accent: string; freeEpisodes: number; coinPrice: number; genres: string[] };
type NextSeries = { slug: string; title: string; poster: string; backdrop: string; accent: string; genres: string[]; episodes: number } | null;

type Props = {
  series: Series;
  episodes: FeedEpisode[];
  start: number;
  nextSeries: NextSeries;
  signedIn: boolean;
  coins: number;
  passActive: boolean;
  inList: boolean;
  passPrice: Product;
  autoplayNext?: boolean;
  /** language spoken in the series */
  spoken: string;
  /** the signed-in viewer's saved choice */
  subtitles: SubtitleChoice;
};
type Sheet = "episodes" | "comments" | "subtitles";

/** Full-screen vertical player. Every episode is one screen; swipe, scroll or use the arrow keys to move between them. */
export function Player(p: Props) {
  const feed = useRef<HTMLDivElement>(null);
  const startIndex = Math.max(0, p.episodes.findIndex((e) => e.number === p.start));
  const [active, setActive] = useState(startIndex);
  const [muted, setMuted] = useState(false);
  const [sheet, setSheet] = useState<null | Sheet>(null);
  const [inList, setInList] = useState(p.inList);
  const [toast, setToast] = useState<string | null>(null);
  const subs = useSubtitleChoice(p.subtitles, p.signedIn);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const total = p.episodes.length;
  const slides = total + (p.nextSeries ? 1 : 0);
  const ep = p.episodes[Math.min(active, total - 1)];
  const trackFor = (e: FeedEpisode) => (subs.ready ? pickTrack(e.subtitles, subs.choice, p.spoken, subs.browserLang) : null);

  // open on the requested episode
  useEffect(() => {
    const el = feed.current;
    if (el) el.scrollTop = startIndex * el.clientHeight;
    if (new URLSearchParams(location.search).get("comments") === "1") setSheet("comments");
  }, [startIndex]);

  // which screen is in view
  useEffect(() => {
    const el = feed.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.index));
      },
      { root: el, threshold: 0.6 },
    );
    el.querySelectorAll("[data-index]").forEach((n) => io.observe(n));
    return () => io.disconnect();
  }, [slides]);

  // keep the address bar on the episode being watched
  useEffect(() => {
    if (active >= total) return;
    const url = `/watch/${p.series.slug}/${p.episodes[active].number}`;
    if (location.pathname !== url) window.history.replaceState(null, "", url);
  }, [active, total, p.series.slug, p.episodes]);

  const goTo = useCallback((i: number, smooth = true) => {
    const el = feed.current;
    if (!el || i < 0 || i >= slides) return;
    el.scrollTo({ top: i * el.clientHeight, behavior: smooth ? "smooth" : "auto" });
  }, [slides]);

  // keyboard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (sheet || t.tagName === "INPUT" || t.tagName === "TEXTAREA") return;
      if (e.key === "ArrowDown" || e.key === "j") {
        e.preventDefault();
        track("feed_swipe", { dir: "next" });
        goTo(active + 1);
      }
      if (e.key === "ArrowUp" || e.key === "k") {
        e.preventDefault();
        track("feed_swipe", { dir: "prev" });
        goTo(active - 1);
      }
      if (e.key === "m") setMuted((m) => !m);
      if (e.key === "c" && !e.metaKey && !e.ctrlKey && ep.subtitles.length) setSheet("subtitles");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, ep, goTo, sheet]);

  return (
    <div className="fixed inset-0 overflow-hidden bg-black">
      <div
        ref={feed}
        data-testid="feed"
        className={cn("no-scrollbar h-dvh snap-y snap-mandatory overflow-y-scroll overscroll-contain", sheet && "overflow-hidden")}
      >
        {p.episodes.map((e, i) => (
          <Slide
            key={e.id}
            index={i}
            p={p}
            ep={e}
            active={i === active && (!sheet || sheet === "subtitles")}
            subtitle={trackFor(e)}
            near={Math.abs(i - active) <= 1}
            muted={muted}
            setMuted={setMuted}
            inList={inList}
            setInList={setInList}
            setSheet={setSheet}
            setToast={setToast}
            commentCount={counts[e.id] ?? e.comments}
            onEnded={() => {
              if (p.autoplayNext !== false) goTo(i + 1);
            }}
          />
        ))}
        {p.nextSeries && <NextSeriesSlide index={total} next={p.nextSeries} active={active === total} autoplay={p.autoplayNext !== false} />}
      </div>

      {/* top bar */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-30 flex items-center justify-between bg-gradient-to-b from-black/60 to-transparent p-4 sm:p-6">
        <Link href={`/series/${p.series.slug}`} className="btn btn-glass btn-sm pointer-events-auto gap-2 pl-3">
          <ArrowLeft size={16} /> <span className="max-w-[44vw] truncate">{p.series.title}</span>
        </Link>
        <div className="pointer-events-auto flex items-center gap-2">
          <button onClick={() => setMuted((m) => !m)} className="btn btn-glass btn-sm btn-icon size-9" aria-label={muted ? "Unmute" : "Mute"}>
            {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>
          {!p.passActive && p.signedIn && (
            <Link href="/wallet" className="btn btn-glass btn-sm"><Coins size={15} className="text-warn" /> {p.coins}</Link>
          )}
          <Link href="/" className="btn btn-glass btn-sm btn-icon size-9" aria-label="Close"><X size={16} /></Link>
        </div>
      </div>

      {/* desktop up / down */}
      <div className="absolute right-6 top-1/2 z-30 hidden -translate-y-1/2 flex-col gap-2 md:flex">
        <button disabled={active <= 0} onClick={() => goTo(active - 1)} className="btn btn-glass btn-icon disabled:opacity-30" aria-label="Previous episode"><ChevronUp size={20} /></button>
        <button disabled={active >= slides - 1} onClick={() => goTo(active + 1)} className="btn btn-glass btn-icon disabled:opacity-30" aria-label="Next episode"><ChevronDown size={20} /></button>
      </div>

      <AnimatePresence>
        {sheet && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSheet(null)} className="absolute inset-0 z-40 bg-black/50" />
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 260, damping: 30 }}
              className="glass-strong absolute inset-x-0 bottom-0 z-50 mx-auto max-h-[75dvh] max-w-xl overflow-hidden rounded-t-[32px]"
            >
              <div className="mx-auto mt-3 h-1.5 w-10 rounded-full bg-white/25" />
              {sheet === "episodes" ? (
                <EpisodesSheet
                  p={p}
                  current={ep.number}
                  pick={(i) => {
                    setSheet(null);
                    requestAnimationFrame(() => goTo(i, false));
                  }}
                />
              ) : sheet === "subtitles" ? (
                <SubtitlesSheet
                  tracks={ep.subtitles}
                  current={trackFor(ep)?.lang ?? null}
                  spoken={p.spoken}
                  pick={(lang) => {
                    subs.choose(lang, p.spoken);
                    track("subtitles_changed", { seriesId: p.series.id, episodeId: ep.id, lang: lang ?? "off" });
                    setSheet(null);
                  }}
                />
              ) : (
                <Comments
                  key={ep.id}
                  episodeId={ep.id}
                  signedIn={p.signedIn}
                  loginHref={`/login?next=/watch/${p.series.slug}/${ep.number}`}
                  onCount={(n) => setCounts((c) => ({ ...c, [ep.id]: n }))}
                />
              )}
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {toast && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} onAnimationComplete={() => setTimeout(() => setToast(null), 2200)} className="glass-strong absolute bottom-8 left-1/2 z-50 -translate-x-1/2 whitespace-nowrap rounded-full px-5 py-3 text-sm">
            {toast} · <Link href={`/login?next=/watch/${p.series.slug}/${ep.number}`} className="font-semibold underline">Log in</Link>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

const SPEEDS = [1, 1.25, 1.5, 2];

function Slide({ index, p, ep, active, subtitle, near, muted, setMuted, inList, setInList, setSheet, setToast, commentCount, onEnded }: {
  index: number;
  p: Props;
  ep: FeedEpisode;
  active: boolean;
  subtitle: SubtitleTrack | null;
  near: boolean;
  muted: boolean;
  setMuted: (fn: (m: boolean) => boolean) => void;
  inList: boolean;
  setInList: (b: boolean) => void;
  setSheet: (s: Sheet) => void;
  setToast: (s: string) => void;
  commentCount: number;
  onEnded: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [dur, setDur] = useState(ep.durationSec);
  const [speed, setSpeed] = useState(1);
  const [failed, setFailed] = useState(false);
  const [liked, setLiked] = useState(ep.liked);
  const [likes, setLikes] = useState(ep.likes);
  const [hearts, setHearts] = useState<{ id: number; x: number; y: number }[]>([]);
  const [seeking, setSeeking] = useState(false);
  const lastSave = useRef(0);
  const resumed = useRef(false);
  const tapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const locked = !ep.videoUrl;
  const src = near ? ep.videoUrl : null;

  // attach the source (HLS or MP4) while this screen is in view or next to it
  useEffect(() => {
    const el = video.current;
    if (!el || !src) return;
    let hls: { destroy(): void } | null = null;
    if (src.includes(".m3u8") && !el.canPlayType("application/vnd.apple.mpegurl")) {
      import("hls.js").then(({ default: Hls }) => {
        if (Hls.isSupported()) {
          const h = new Hls({ startLevel: -1, capLevelToPlayerSize: true });
          h.loadSource(src);
          h.attachMedia(el);
          hls = h;
        }
      });
    } else el.src = src;
    return () => hls?.destroy();
  }, [src]);

  // play only the screen in view
  useEffect(() => {
    const el = video.current;
    if (!el || locked) return;
    if (!active) {
      el.pause();
      return;
    }
    if (!resumed.current && ep.resumeAt > 3 && ep.resumeAt < ep.durationSec - 3) el.currentTime = ep.resumeAt;
    else if (el.ended) el.currentTime = 0;
    resumed.current = true;
    el.muted = muted;
    el.play().catch(() => {
      el.muted = true;
      setMuted(() => true);
      el.play().catch(() => setPlaying(false));
    });
    track("episode_started", { seriesId: p.series.id, episodeId: ep.id, number: ep.number });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, locked, src]);

  useEffect(() => {
    if (video.current) video.current.muted = muted;
  }, [muted]);

  useEffect(() => {
    if (video.current) video.current.playbackRate = speed;
  }, [speed]);

  useEffect(() => {
    if (active && locked) track("paywall_shown", { seriesId: p.series.id, number: ep.number });
  }, [active, locked, p.series.id, ep.number]);

  // space bar pauses the screen in view
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === " " && t.tagName !== "INPUT" && t.tagName !== "TEXTAREA" && t.tagName !== "BUTTON") {
        e.preventDefault();
        toggle();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  function toggle() {
    const el = video.current;
    if (!el) return;
    if (el.paused) el.play().catch(() => {});
    else el.pause();
  }

  async function like(at?: { x: number; y: number }) {
    const id = Date.now();
    setHearts((h) => [...h, { id, x: at?.x ?? 0, y: at?.y ?? 0 }]);
    setTimeout(() => setHearts((h) => h.filter((x) => x.id !== id)), 1000);
    if (liked && at) return; // double tap only adds a like
    const r = await toggleLike(ep.id);
    if (!r.ok && r.needLogin) return setToast("Log in to like episodes");
    if (r.ok) {
      setLiked(r.liked);
      setLikes((n) => n + (r.liked ? 1 : -1));
    }
  }

  // single tap pauses, double tap likes
  function onTap(e: React.MouseEvent) {
    const rect = e.currentTarget.getBoundingClientRect();
    const at = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    if (tapTimer.current) {
      clearTimeout(tapTimer.current);
      tapTimer.current = null;
      like(at);
      return;
    }
    tapTimer.current = setTimeout(() => {
      tapTimer.current = null;
      toggle();
    }, 240);
  }

  const pct = dur ? Math.min(100, (time / dur) * 100) : 0;

  return (
    <section data-index={index} aria-label={`Episode ${ep.number}`} className="relative h-dvh w-full snap-start snap-always overflow-hidden bg-black">
      {/* ambient fill behind the picture on wide screens */}
      <div className="absolute inset-0 hidden opacity-50 md:block">
        <Poster src={p.series.poster} title="" accent={p.series.accent} showTitle={false} className="size-full scale-125 blur-[80px]" sizes="40vw" />
      </div>
      <div className="absolute inset-0 hidden bg-black/50 md:block" />

      {/* the picture: edge to edge on phones, full height on wide screens */}
      <div className="absolute inset-y-0 left-1/2 w-full -translate-x-1/2 md:w-[calc(100dvh*9/16)]">
        {locked ? (
          <Poster src={p.series.poster} title="" accent={p.series.accent} showTitle={false} className="absolute inset-0 scale-105 blur-md" sizes="(min-width: 768px) 60vh, 100vw" />
        ) : (
          <>
            <video
              ref={video}
              playsInline
              preload={near ? "auto" : "none"}
              poster={p.series.poster}
              className="absolute inset-0 size-full object-cover"
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
              onTimeUpdate={(e) => {
                const t = e.currentTarget.currentTime;
                if (!seeking) setTime(t);
                if (p.signedIn && Date.now() - lastSave.current > 10000) {
                  lastSave.current = Date.now();
                  saveProgress(ep.id, p.series.id, t, false);
                }
              }}
              onLoadedMetadata={(e) => {
                setDur(e.currentTarget.duration || ep.durationSec);
                setFailed(false);
              }}
              onError={() => src && setFailed(true)}
              onEnded={() => {
                setPlaying(false);
                if (p.signedIn) saveProgress(ep.id, p.series.id, dur, true);
                track("episode_completed", { seriesId: p.series.id, episodeId: ep.id, number: ep.number });
                if (active) onEnded();
              }}
            />
            <button type="button" onClick={onTap} aria-label={playing ? "Pause" : "Play"} className="absolute inset-0 z-[1] cursor-default" />
            {failed && (
              <div className="absolute inset-0 z-[2] grid place-items-center bg-black/70 p-8 text-center">
                <div>
                  <p className="font-semibold">This episode couldn&apos;t load</p>
                  <p className="mt-1 text-sm text-mute">Check your connection and try again.</p>
                  <button
                    className="btn btn-brand btn-sm mt-4"
                    onClick={() => {
                      setFailed(false);
                      video.current?.load();
                      video.current?.play().catch(() => {});
                    }}
                  >
                    Retry
                  </button>
                </div>
              </div>
            )}
            <AnimatePresence>
              {active && !playing && !failed && time > 0 && (
                <motion.div initial={{ opacity: 0, scale: 1.3 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }} className="pointer-events-none absolute left-1/2 top-1/2 z-[2] grid size-20 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-black/30 backdrop-blur-md">
                  <Play size={34} fill="white" />
                </motion.div>
              )}
            </AnimatePresence>
            {active && muted && playing && (
              <button onClick={() => setMuted(() => false)} className="btn btn-glass btn-sm absolute left-1/2 top-20 z-[3] -translate-x-1/2 gap-2">
                <VolumeX size={15} /> Tap to unmute
              </button>
            )}
          </>
        )}

        {/* hearts where you double tap */}
        <div className="pointer-events-none absolute inset-0 z-[4]">
          <AnimatePresence>
            {hearts.map((h) => (
              <motion.div
                key={h.id}
                initial={{ opacity: 0, scale: 0.4, rotate: (h.id % 30) - 15 }}
                animate={{ opacity: [0, 1, 1, 0], scale: [0.4, 1.2, 1, 1.4], y: -80 }}
                transition={{ duration: 0.95, ease: "easeOut" }}
                className="absolute text-coral drop-shadow-[0_8px_24px_rgba(0,0,0,0.5)]"
                style={h.x || h.y ? { left: h.x - 44, top: h.y - 44 } : { right: 24, bottom: 260 }}
              >
                <Heart size={88} fill="currentColor" />
              </motion.div>
            ))}
          </AnimatePresence>
        </div>

        {/* episode info */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[5] bg-gradient-to-t from-black/85 via-black/35 to-transparent px-4 pb-7 pr-20 pt-24 sm:px-5">
          {subtitle && near && <SubtitleLine key={subtitle.url} track={subtitle} video={video} active={active} />}
          <p className="text-xs font-semibold uppercase tracking-wider text-flame">Episode {ep.number} of {p.episodes.length}</p>
          <p className="mt-1 text-lg font-semibold leading-tight">{ep.title}</p>
          <p className="mt-1 text-xs text-white/56">{p.series.genres.join(" · ")}</p>
          {!locked && (
            <div className="pointer-events-auto mt-3 flex items-center gap-3 text-xs text-white/70">
              <span className="tabular-nums">{formatDuration(Math.floor(time))} / {formatDuration(Math.floor(dur))}</span>
              <button onClick={() => setSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length])} className="rounded-full bg-white/15 px-2 py-0.5 font-semibold" aria-label="Playback speed">{speed}x</button>
              {ep.subtitles.length > 0 && (
                <button onClick={() => setSheet("subtitles")} className="flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-0.5 font-semibold" aria-label={`Subtitles: ${subtitle ? languageName(subtitle.lang) : "off"}`}>
                  <Subtitles size={14} /> {subtitle ? languageName(subtitle.lang) : "Subtitles off"}
                </button>
              )}
            </div>
          )}
        </div>

        {/* progress bar along the bottom edge */}
        {!locked && (
          <input
            type="range"
            min={0}
            max={dur || 1}
            step={0.1}
            value={time}
            onPointerDown={() => setSeeking(true)}
            onPointerUp={() => setSeeking(false)}
            onChange={(e) => {
              const t = Number(e.target.value);
              setTime(t);
              if (video.current) video.current.currentTime = t;
            }}
            className="absolute inset-x-0 bottom-0 z-[6] h-1 w-full cursor-pointer appearance-none bg-transparent transition-[height] hover:h-1.5 [&::-moz-range-thumb]:size-3 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-white [&::-webkit-slider-thumb]:size-3 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white"
            style={{ background: `linear-gradient(90deg, #fff ${pct}%, rgba(255,255,255,0.2) ${pct}%)` }}
            aria-label="Seek"
          />
        )}

        {/* action rail */}
        <div className="absolute bottom-24 right-3 z-[7] flex flex-col items-center gap-4 md:-right-20 md:bottom-10">
          <Rail p={p} ep={ep} liked={liked} likes={likes} commentCount={commentCount} inList={inList} like={() => like()} setInList={setInList} setSheet={setSheet} setToast={setToast} />
        </div>

        {locked && <UnlockSheet p={p} ep={ep} />}
      </div>
    </section>
  );
}

function NextSeriesSlide({ index, next, active, autoplay }: { index: number; next: NonNullable<NextSeries>; active: boolean; autoplay: boolean }) {
  const router = useRouter();
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    setLeft(active && autoplay ? 5 : null);
  }, [active, autoplay]);
  useEffect(() => {
    if (left === null) return;
    if (left <= 0) {
      router.push(`/watch/${next.slug}/1`);
      return;
    }
    const t = setTimeout(() => setLeft((n) => (n === null ? null : n - 1)), 1000);
    return () => clearTimeout(t);
  }, [left, next.slug, router]);
  return (
    <section data-index={index} aria-label="Next series" className="relative grid h-dvh w-full snap-start snap-always place-items-center overflow-hidden bg-black">
      <div className="absolute inset-0 opacity-50">
        <Poster src={next.backdrop} title="" accent={next.accent} showTitle={false} className="size-full scale-110 blur-2xl" sizes="100vw" />
      </div>
      <div className="absolute inset-0 bg-black/60" />
      <div className="relative z-10 px-8 text-center">
        <p className="eyebrow">You finished the series. Up next</p>
        <div className="relative mx-auto mt-6 aspect-[2/3] w-44 overflow-hidden rounded-[18px] shadow-[0_30px_80px_-20px_rgba(0,0,0,0.9)]">
          <Poster src={next.poster} title={next.title} accent={next.accent} className="size-full" sizes="176px" />
        </div>
        <p className="mt-5 text-2xl font-semibold tracking-[-0.03em]">{next.title}</p>
        <p className="mt-1 text-sm text-white/56">{next.genres.slice(0, 2).join(" · ")} · {next.episodes} episodes</p>
        <div className="mt-6 flex items-center justify-center gap-3">
          <Link href={`/watch/${next.slug}/1`} className="btn btn-brand">
            <Play size={16} fill="currentColor" /> {left !== null ? `Playing in ${left}s` : "Play episode 1"}
          </Link>
          {left !== null && <button onClick={() => setLeft(null)} className="btn btn-glass">Cancel</button>}
        </div>
      </div>
    </section>
  );
}

function Btn({ onClick, label, children, count }: { onClick: () => void; label: string; children: React.ReactNode; count?: string }) {
  return (
    <button onClick={onClick} className="flex flex-col items-center gap-1 text-[11px] font-medium" aria-label={label}>
      <span className="grid size-12 place-items-center rounded-full bg-black/25 backdrop-blur-xl transition hover:scale-110 hover:bg-white/20 active:scale-95 md:bg-white/12">{children}</span>
      <span className="text-white/80 [text-shadow:0_1px_4px_rgba(0,0,0,0.6)]">{count ?? label}</span>
    </button>
  );
}

function Rail({ p, ep, liked, likes, commentCount, inList, like, setInList, setSheet, setToast }: {
  p: Props; ep: FeedEpisode; liked: boolean; likes: number; commentCount: number; inList: boolean; like: () => void;
  setInList: (b: boolean) => void; setSheet: (s: Sheet) => void; setToast: (s: string) => void;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <>
      <Btn onClick={like} label={liked ? "Unlike" : "Like"} count={likes ? String(likes) : "Like"}>
        <Heart size={22} className={cn(liked && "text-coral")} fill={liked ? "currentColor" : "none"} />
      </Btn>
      <Btn onClick={() => setSheet("comments")} label="Comments" count={commentCount ? String(commentCount) : "Comment"}>
        <MessageCircle size={22} />
      </Btn>
      <Btn onClick={() => setSheet("episodes")} label="Episodes">
        <LayoutGrid size={22} />
      </Btn>
      <Btn
        onClick={async () => {
          const r = await toggleList(p.series.id);
          if (!r.ok && r.needLogin) return setToast("Log in to save series");
          if (r.ok) setInList(r.inList);
        }}
        label="My List"
      >
        {inList ? <Check size={22} /> : <Plus size={22} />}
      </Btn>
      <Btn
        onClick={async () => {
          const url = `${location.origin}/watch/${p.series.slug}/${ep.number}`;
          track("share", { seriesId: p.series.id, number: ep.number });
          if (navigator.share) await navigator.share({ title: p.series.title, url }).catch(() => {});
          else {
            await navigator.clipboard.writeText(url).catch(() => {});
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }
        }}
        label="Share"
        count={copied ? "Copied" : "Share"}
      >
        <Share2 size={22} />
      </Btn>
    </>
  );
}

function UnlockSheet({ p, ep }: { p: Props; ep: FeedEpisode }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const enough = p.coins >= p.series.coinPrice;
  const intro = p.passPrice.kind === "pass" ? p.passPrice.introCents ?? p.passPrice.priceCents : 0;
  const here = `/watch/${p.series.slug}/${ep.number}`;
  return (
    <div className="absolute inset-0 z-[8] flex flex-col justify-end bg-gradient-to-t from-black via-black/70 to-black/30 p-5 pb-8">
      <div className="glass-strong rounded-[20px] p-5">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-full bg-white/10"><Lock size={18} /></span>
          <div>
            <p className="font-semibold">Unlock episode {ep.number}</p>
            <p className="text-xs text-mute">The free episodes end here. Find out what happens next.</p>
          </div>
        </div>
        {!p.signedIn ? (
          <div className="mt-5 space-y-2.5">
            <Link href={`/signup?next=${here}`} className="btn btn-brand h-12 w-full">Create free account · get 100 coins</Link>
            <Link href={`/login?next=${here}`} className="btn btn-glass h-11 w-full">I have an account</Link>
          </div>
        ) : (
          <div className="mt-5 space-y-2.5">
            <button
              disabled={pending}
              onClick={() =>
                start(async () => {
                  setErr(null);
                  if (!enough) return router.push(`/wallet?need=${p.series.coinPrice - p.coins}&back=${here}`);
                  const r = await unlock(ep.id);
                  if (!r.ok) return setErr(r.error === "not_enough_coins" ? "Not enough coins" : r.error);
                  router.refresh();
                })
              }
              className="btn btn-primary h-12 w-full"
            >
              {pending ? <Loader2 size={18} className="animate-spin" /> : <Coins size={18} />}
              {enough ? `Unlock for ${p.series.coinPrice} coins` : "Get coins"}
              <span className="text-xs font-normal opacity-60">· you have {p.coins}</span>
            </button>
            <Link href={`/pricing?back=${here}`} className="btn btn-brand h-12 w-full">
              <Crown size={18} /> Flimza Pass · first week {money(intro)}
            </Link>
            {err && <p className="text-center text-sm text-bad">{err}</p>}
          </div>
        )}
      </div>
    </div>
  );
}

function EpisodesSheet({ p, current, pick }: { p: Props; current: number; pick: (i: number) => void }) {
  return (
    <div className="p-5">
      <div className="flex items-baseline justify-between">
        <p className="text-lg font-semibold">{p.series.title}</p>
        <p className="text-sm text-mute">{p.episodes.length} episodes</p>
      </div>
      <div className="no-scrollbar mt-4 grid max-h-[55dvh] grid-cols-5 gap-2 overflow-y-auto pb-4 sm:grid-cols-6">
        {p.episodes.map((e, i) => (
          <button
            key={e.number}
            onClick={() => pick(i)}
            aria-label={`Episode ${e.number}`}
            className={cn(
              "relative grid aspect-square place-items-center rounded-2xl text-sm font-semibold transition",
              e.number === current ? "bg-white text-black" : "bg-white/7 hover:bg-white/14",
            )}
          >
            {e.number}
            {!e.open && <Lock size={10} className="absolute right-1.5 top-1.5 opacity-60" />}
            {e.done && e.number !== current && <Check size={10} className="absolute left-1.5 top-1.5 text-good" />}
          </button>
        ))}
      </div>
    </div>
  );
}
