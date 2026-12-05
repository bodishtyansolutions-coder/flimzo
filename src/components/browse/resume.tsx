import Link from "next/link";
import { Play, Info } from "@/components/icons";
import { Poster } from "../poster";
import { TitleArt } from "./title-art";
import type { CardItem } from "./types";

/** Big "jump back in" card that leads the signed-in home. */
export function ResumeHero({ it, total, minutesLeft }: { it: CardItem; total: number; minutesLeft: number }) {
  const ep = it.episode ?? 1;
  const pct = Math.round((it.progress ?? 0) * 100);
  return (
    <section className="px-page">
      <div className="group relative isolate overflow-hidden rounded-[24px] border border-white/8 bg-ink-2">
        <div className="absolute inset-0 -z-10">
          <Poster src={it.backdrop} title={it.title} accent={it.accent} showTitle={false} className="size-full transition-transform duration-[2.5s] ease-out group-hover:scale-[1.03] max-sm:hidden" sizes="90vw" priority />
          <Poster src={it.poster} title={it.title} accent={it.accent} showTitle={false} className="size-full sm:hidden" sizes="100vw" priority />
          <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent sm:bg-gradient-to-r sm:from-black sm:via-black/55" />
        </div>
        <div className="flex min-h-[440px] flex-col justify-end p-6 sm:min-h-[400px] sm:max-w-xl sm:p-10 lg:min-h-[460px]">
          <p className="eyebrow">Continue watching</p>
          <TitleArt title={it.title} logo={it.logo} className="mt-3 text-balance text-[clamp(2rem,4.5vw,3.75rem)] font-semibold uppercase leading-[0.9] tracking-[-0.04em]" />
          <p className="mt-3 text-[15px] text-white/70">
            Episode {ep} of {total}
            {pct > 0 && <> · {minutesLeft > 0 ? `${minutesLeft} min left` : "almost done"}</>}
          </p>
          <div className="mt-4 h-1 w-full max-w-sm overflow-hidden rounded-full bg-white/15">
            <div className="h-full rounded-full bg-accent" style={{ width: `${Math.max(pct, 2)}%` }} />
          </div>
          <div className="mt-6 flex flex-wrap gap-2.5">
            <Link href={`/watch/${it.slug}/${ep}`} className="btn btn-brand h-11 gap-2 px-6">
              <Play size={16} fill="currentColor" /> {pct > 0 ? "Resume" : `Play episode ${ep}`}
            </Link>
            <Link href={`/series/${it.slug}`} className="btn btn-glass h-11 gap-2 px-5">
              <Info size={17} /> Episodes
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
