"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "motion/react";
import { Plus, Check, ThumbsUp, ThumbsDown, Heart, Share2 } from "@/components/icons";
import { rateSeries, toggleList } from "@/lib/actions";
import { track } from "../analytics";
import { cn } from "@/lib/utils";

export function SeriesActions({ seriesId, slug, title, inList, rating }: { seriesId: string; slug: string; title: string; inList: boolean; rating: number }) {
  const [list, setList] = useState(inList);
  const [rate, setRate] = useState(rating);
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [, start] = useTransition();
  const router = useRouter();
  const guard = (r: { ok: boolean; needLogin?: boolean }) => {
    if (!r.ok && r.needLogin) router.push(`/login?next=/series/${slug}`);
    return r.ok;
  };
  const RateIcon = rate === 2 ? Heart : rate === -1 ? ThumbsDown : ThumbsUp;
  return (
    <>
      <button aria-pressed={list} aria-label={list ? "Remove from My List" : "Add to My List"} title={list ? "Saved. We'll notify you about new episodes." : "Save and get new-episode alerts"} className="btn btn-glass h-11 px-5" onClick={() => start(async () => { const r = await toggleList(seriesId); if (guard(r) && r.ok) { setList(r.inList); track("series_list_updated", { seriesId, inList: r.inList }); } })}>
        {list ? <Check size={18} /> : <Plus size={18} />} My List
      </button>
      <div className="relative" onMouseLeave={() => setOpen(false)}>
        <button className={cn("btn btn-round size-11", rate !== 0 && "bg-white/25")} onClick={() => setOpen((o) => !o)} onMouseEnter={() => setOpen(true)} aria-label="Rate">
          <RateIcon size={18} fill={rate !== 0 ? "currentColor" : "none"} />
        </button>
        <AnimatePresence>
          {open && (
            <motion.div initial={{ opacity: 0, scale: 0.8, y: 6 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.8 }} className="glass-strong absolute bottom-14 left-1/2 z-20 flex -translate-x-1/2 gap-1 rounded-full p-1.5">
              {([
                [-1, ThumbsDown, "Not for me"],
                [1, ThumbsUp, "I like this"],
                [2, Heart, "Love this"],
              ] as const).map(([val, Icon, label]) => (
                <button
                  key={val}
                  title={label}
                  onClick={() => start(async () => { const nv = rate === val ? 0 : val; const r = await rateSeries(seriesId, nv as -1 | 0 | 1 | 2); if (guard(r)) { setRate(nv); track("series_rated", { seriesId, rating: nv }); } setOpen(false); })}
                  className={cn("grid size-10 place-items-center rounded-full transition hover:bg-white/15", rate === val && "bg-white text-black")}
                >
                  <Icon size={17} />
                </button>
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <button
        className="btn btn-round size-11"
        aria-label="Share"
        onClick={async () => {
          const url = `${location.origin}/series/${slug}`;
          track("share", { seriesId });
          if (navigator.share) await navigator.share({ title, url }).catch(() => {});
          else {
            await navigator.clipboard.writeText(url);
            setCopied(true);
            setTimeout(() => setCopied(false), 1600);
          }
        }}
      >
        {copied ? <Check size={18} /> : <Share2 size={18} />}
      </button>
    </>
  );
}
