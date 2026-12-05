import Link from "next/link";
import { Avatar } from "@/components/social/avatar";
import { BookOpen, Bookmark, ChevronUp, Film, MessageCircle, Star } from "@/components/icons";
import { TALE_STATUS, type TaleCard } from "@/lib/tales-meta";
import { cn, timeAgo } from "@/lib/utils";

const TONE: Record<string, string> = {
  mute: "bg-white/8 text-white/70",
  warn: "bg-warn/12 text-warn",
  good: "bg-good/12 text-good",
  bad: "bg-bad/12 text-bad",
  accent: "bg-accent/18 text-[#8db2ff]",
};

export function StatusPill({ status, className }: { status: string; className?: string }) {
  const s = TALE_STATUS[status] ?? { label: status, tone: "mute" as const };
  return <span className={cn("inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium", TONE[s.tone], className)}>{s.label}</span>;
}

export function ThemeChip({ theme, href, on }: { theme: string; href?: string; on?: boolean }) {
  const cls = cn("inline-flex h-7 items-center rounded-full border px-3 text-xs font-medium transition-colors", on ? "border-white bg-white text-black" : "border-white/10 text-white/70 hover:border-white/30 hover:text-white");
  return href ? <Link href={href} className={cls}>{theme}</Link> : <span className={cls}>{theme}</span>;
}

/** A story on the board. Plain server markup: the whole card links to the story. */
export function TaleCardView({ t, rank, showStatus }: { t: TaleCard; rank?: number; showStatus?: boolean }) {
  const adapted = ["picked", "production", "released"].includes(t.status);
  return (
    <Link href={`/stories/${t.slug}`} className="card card-hover group relative flex h-full flex-col overflow-hidden p-5 sm:p-6">
      {adapted && <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent to-transparent" />}
      <div className="flex items-center gap-2.5 text-xs text-white/50">
        <Avatar name={t.author.name} color={t.author.avatar} size={22} />
        <span className="truncate text-white/70">{t.author.name}</span>
        {t.publishedAt && <span className="shrink-0">· {timeAgo(t.publishedAt)}</span>}
        <span className="ml-auto flex shrink-0 items-center gap-1.5">
          {t.featured && <Star size={14} weight="fill" className="text-warn" aria-label="Staff pick" />}
          {rank != null && <span className="font-mono text-white/35">#{rank}</span>}
        </span>
      </div>
      <h3 className="mt-4 text-balance text-[1.2rem] font-semibold leading-snug tracking-[-0.02em] transition-colors group-hover:text-white">{t.title}</h3>
      <p className="mt-2 line-clamp-3 text-[15px] leading-relaxed text-white/56">{t.hook}</p>
      <div className="mt-4 flex flex-wrap gap-1.5">
        {(showStatus || adapted) && <StatusPill status={t.status} />}
        {t.series && (
          <span className="inline-flex items-center gap-1 rounded-full bg-accent/18 px-2.5 py-1 text-xs font-medium text-[#8db2ff]">
            <Film size={12} /> {t.series.title}
          </span>
        )}
        {t.themes.slice(0, 2).map((th) => (
          <span key={th} className="rounded-full bg-white/6 px-2.5 py-1 text-xs text-white/60">{th}</span>
        ))}
      </div>
      <div className="mt-auto flex items-center gap-4 pt-5 text-[13px] text-white/50 tabular-nums">
        <span className="flex items-center gap-1"><ChevronUp size={16} /> {t.votes}</span>
        <span className="flex items-center gap-1"><MessageCircle size={15} /> {t.comments}</span>
        <span className="flex items-center gap-1"><Bookmark size={14} /> {t.saves}</span>
        <span className="ml-auto flex items-center gap-1"><BookOpen size={15} /> {t.minutes} min</span>
      </div>
    </Link>
  );
}

export function TaleGrid({ tales, ranked, showStatus }: { tales: TaleCard[]; ranked?: boolean; showStatus?: boolean }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {tales.map((t, i) => (
        <TaleCardView key={t.id} t={t} rank={ranked ? i + 1 : undefined} showStatus={showStatus} />
      ))}
    </div>
  );
}
