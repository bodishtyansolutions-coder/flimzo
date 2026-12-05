"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Play, Volume2, VolumeX, ArrowLeft, Plus, Check, Share2, ThumbsDown, Info } from "@/components/icons";
import { Poster } from "../poster";
import { track } from "../analytics";
import { rateSeries, toggleList } from "@/lib/actions";

type Item = { id: string; slug: string; title: string; tagline: string; genres: string[]; poster: string; accent: string; trailerUrl: string | null; episodeCount: number; match?: number; inList?: boolean };

export function Feed({ items: initial, signedIn, autoplay = true }: { items: Item[]; signedIn: boolean; autoplay?: boolean }) {
  const [items, setItems] = useState(initial);
  const [active, setActive] = useState(0);
  const [muted, setMuted] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const els = root.current?.querySelectorAll("[data-idx]");
    if (!els) return;
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setActive(Number((e.target as HTMLElement).dataset.idx))),
      { threshold: 0.6 },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [items.length]);
  useEffect(() => {
    if (active > 0) track("feed_swipe", { index: active });
  }, [active]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "m") setMuted((m) => !m);
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        root.current?.scrollBy({ top: (e.key === "ArrowDown" ? 1 : -1) * window.innerHeight, behavior: "smooth" });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const needLogin = (what: string) => {
    setToast(`Log in to ${what}`);
    return false;
  };

  return (
    <div ref={root} className="no-scrollbar fixed inset-0 snap-y snap-mandatory overflow-y-scroll bg-black">
      <div className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-center justify-between p-4 sm:p-6">
        <Link href="/" className="btn btn-glass btn-sm pointer-events-auto pl-3"><ArrowLeft size={16} /> Home</Link>
        <p className="eyebrow rounded-full border border-white/10 bg-black/40 px-4 py-2 backdrop-blur-md">For You</p>
        <button onClick={() => setMuted((m) => !m)} className="btn btn-glass btn-sm btn-icon pointer-events-auto size-9" aria-label={muted ? "Unmute" : "Mute"}>
          {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
        </button>
      </div>
      {items.length === 0 && (
        <div className="grid h-dvh place-items-center px-6 text-center">
          <div>
            <p className="text-2xl font-semibold">You&apos;ve seen everything.</p>
            <Link href="/discover" className="btn btn-brand mt-6">Browse the catalog</Link>
          </div>
        </div>
      )}
      {items.map((it, i) => (
        <section key={it.id} data-idx={i} className="relative flex h-dvh snap-start snap-always items-center justify-center">
          <div className="absolute inset-0 opacity-50">
            <Poster src={it.poster} title="" accent={it.accent} showTitle={false} className="size-full scale-110 blur-3xl" sizes="100vw" />
          </div>
          <div className="relative h-full w-full overflow-hidden bg-black sm:aspect-[9/16] sm:h-[92dvh] sm:w-auto sm:max-w-full sm:rounded-[20px] sm:border sm:border-white/10">
            <Poster src={it.poster} title="" accent={it.accent} showTitle={false} className="absolute inset-0" sizes="520px" priority={i < 2} />
            {autoplay && Math.abs(active - i) <= 1 && it.trailerUrl && <Clip src={it.trailerUrl} play={active === i} muted={muted} />}
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black via-black/50 to-transparent p-6 pb-28 pr-20 sm:pb-8">
              <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  {it.match && <span className="rating font-medium">{it.match}% match</span>}
                  {it.genres.slice(0, 2).map((g) => <span key={g} className="tag">{g}</span>)}
                </div>
                <h2 className="mt-3 text-3xl font-semibold uppercase leading-[0.95] tracking-[-0.04em]">{it.title}</h2>
                <p className="mt-2 text-white/70">{it.tagline}</p>
                <div className="mt-5 flex gap-2">
                  <Link href={`/watch/${it.slug}/1`} className="btn btn-brand h-11 flex-1 gap-2"><Play size={16} fill="currentColor" /> Watch episode 1</Link>
                </div>
              </motion.div>
            </div>
            <div className="absolute bottom-32 right-3 flex flex-col items-center gap-5 sm:bottom-10">
              <Side
                label={it.inList ? "Saved" : "My List"}
                onClick={async () => {
                  if (!signedIn) return needLogin("save series");
                  setItems((l) => l.map((x) => (x.id === it.id ? { ...x, inList: !x.inList } : x)));
                  const r = await toggleList(it.id);
                  if (r.ok) setToast(r.inList ? "Added to My List. We'll tell you when new episodes drop." : "Removed from My List");
                }}
              >
                {it.inList ? <Check size={22} /> : <Plus size={22} />}
              </Side>
              <Side label="Details" href={`/series/${it.slug}`}><Info size={22} /></Side>
              <Side
                label="Share"
                onClick={async () => {
                  const url = `${location.origin}/series/${it.slug}`;
                  track("share", { seriesId: it.id, from: "feed" });
                  if (navigator.share) await navigator.share({ title: it.title, url }).catch(() => {});
                  else {
                    await navigator.clipboard?.writeText(url);
                    setToast("Link copied");
                  }
                }}
              >
                <Share2 size={22} />
              </Side>
              <Side
                label="Not for me"
                onClick={async () => {
                  if (!signedIn) return needLogin("tune your feed");
                  await rateSeries(it.id, -1);
                  setItems((l) => l.filter((x) => x.id !== it.id));
                  setToast("Got it. We'll show you less like this.");
                }}
              >
                <ThumbsDown size={22} />
              </Side>
            </div>
          </div>
        </section>
      ))}
      <AnimatePresence>
        {toast && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10 }} className="fixed inset-x-0 bottom-24 z-30 mx-auto w-fit max-w-[90vw] rounded-full border border-white/10 bg-black/80 px-5 py-2.5 text-sm backdrop-blur-xl sm:bottom-8">
            {toast} {toast.startsWith("Log in") && <Link href="/login?next=/for-you" className="ml-1 font-semibold underline">Log in</Link>}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Side({ label, children, onClick, href }: { label: string; children: React.ReactNode; onClick?: () => void; href?: string }) {
  const inner = (
    <>
      <span className="grid size-12 place-items-center rounded-full border border-white/10 bg-black/40 backdrop-blur-md transition-colors group-hover:bg-white/15">{children}</span>
      <span className="text-[11px] font-medium text-white/80">{label}</span>
    </>
  );
  return href ? (
    <Link href={href} aria-label={label} className="group flex flex-col items-center gap-1">{inner}</Link>
  ) : (
    <motion.button whileTap={{ scale: 0.9 }} onClick={onClick} aria-label={label} className="group flex flex-col items-center gap-1">{inner}</motion.button>
  );
}

function Clip({ src, play, muted }: { src: string; play: boolean; muted: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    v.muted = muted;
    if (play) v.play().catch(() => {});
    else v.pause();
  }, [play, muted]);
  return <video ref={ref} src={src} loop playsInline muted preload="metadata" className="absolute inset-0 size-full object-cover" />;
}
