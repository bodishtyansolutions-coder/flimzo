import Link from "next/link";
import type { Metadata } from "next";
import { PageHero } from "@/components/page-hero";
import { TaleGrid, ThemeChip } from "@/components/tales/card";
import { ArrowRight, Film, Handshake, Pencil, Search, Users } from "@/components/icons";
import { listTales, weekCount } from "@/lib/tales";
import { PROMPTS, THEMES } from "@/lib/tales-meta";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Share Your Story",
  description: "Real stories from real people. Read, vote and comment, and share yours. The best ones become Flimza series, and their storytellers get paid.",
};

const TABS = [
  ["trending", "Trending"],
  ["new", "New"],
  ["top", "Top"],
  ["picked", "Becoming series"],
] as const;

export default async function StoriesBoard({ searchParams }: { searchParams: Promise<{ tab?: string; theme?: string; q?: string }> }) {
  const sp = await searchParams;
  const tab = TABS.some(([k]) => k === sp.tab) ? sp.tab! : "trending";
  const theme = (THEMES as readonly string[]).includes(sp.theme ?? "") ? sp.theme : undefined;
  const q = (sp.q ?? "").trim().slice(0, 80) || undefined;
  const [tales, week] = await Promise.all([listTales({ tab, theme, q }), weekCount()]);
  const link = (o: { tab?: string; theme?: string | null }) => {
    const u = new URLSearchParams();
    const t = o.tab ?? tab;
    if (t !== "trending") u.set("tab", t);
    const th = o.theme === null ? undefined : o.theme ?? theme;
    if (th) u.set("theme", th);
    if (q) u.set("q", q);
    const s = u.toString();
    return `/stories${s ? `?${s}` : ""}`;
  };

  return (
    <div className="px-page mx-auto max-w-[1400px] pt-6">
      <PageHero
        eyebrow={week ? `Share Your Story · ${week} new this week` : "Share Your Story"}
        title={<>Real stories. <span className="text-white/40">The next series.</span></>}
        sub="Read true stories from people like you, vote for the ones that should be on screen, and share your own. When we turn a story into a series, its storyteller gets paid."
      >
        <div className="mt-7 flex flex-wrap gap-2.5">
          <Link href="/stories/new" className="btn btn-brand gap-2"><Pencil size={18} /> Share your story</Link>
          <Link href="/stories/terms" className="btn btn-glass">How it works</Link>
        </div>
      </PageHero>

      <div className="grid gap-3 sm:grid-cols-3">
        {[
          [Users, "The community decides", "Votes, saves, comments and full reads push a story up the board."],
          [Film, "We pick the best", "Our team reads the top stories every week and picks some to make into series."],
          [Handshake, "You get paid", "A share of the series' revenue every month, for as long as it's on Flimza."],
        ].map(([Icon, t, d], i) => {
          const I = Icon as typeof Users;
          return (
            <div key={i} className="card flex gap-4 p-5">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-accent/15 text-[#8db2ff]"><I size={19} /></span>
              <div>
                <p className="font-semibold">{t as string}</p>
                <p className="mt-1 text-sm leading-relaxed text-white/50">{d as string}</p>
              </div>
            </div>
          );
        })}
      </div>

      <div className="sticky top-[66px] z-20 -mx-5 mt-10 border-b border-white/8 bg-black/80 px-5 backdrop-blur-xl">
        <div className="flex items-center gap-6">
          <nav className="no-scrollbar flex flex-1 gap-6 overflow-x-auto">
            {TABS.map(([k, l]) => (
              <Link key={k} href={link({ tab: k })} className={cn("-mb-px shrink-0 border-b-2 py-4 text-[15px] font-medium transition-colors", tab === k ? "border-accent text-white" : "border-transparent text-white/56 hover:text-white")}>{l}</Link>
            ))}
          </nav>
          <form action="/stories" className="relative hidden w-64 sm:block">
            {tab !== "trending" && <input type="hidden" name="tab" value={tab} />}
            {theme && <input type="hidden" name="theme" value={theme} />}
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-white/40" />
            <input name="q" defaultValue={q} placeholder="Search stories" aria-label="Search stories" className="h-9 w-full rounded-full border border-white/10 bg-white/[0.04] pl-9 pr-3 text-sm outline-none focus:border-white/30" />
          </form>
        </div>
      </div>

      <div className="no-scrollbar mt-5 flex gap-2 overflow-x-auto pb-1">
        <ThemeChip theme="All themes" href={link({ theme: null })} on={!theme} />
        {THEMES.map((t) => <ThemeChip key={t} theme={t} href={link({ theme: t })} on={theme === t} />)}
      </div>
      <form action="/stories" className="relative mt-4 sm:hidden">
        <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-white/40" />
        <input name="q" defaultValue={q} placeholder="Search stories" aria-label="Search stories" className="h-10 w-full rounded-full border border-white/10 bg-white/[0.04] pl-9 pr-3 text-sm outline-none focus:border-white/30" />
      </form>

      <div className="mt-6">
        {tales.length ? (
          <TaleGrid tales={tales} ranked={tab === "trending" || tab === "top"} />
        ) : (
          <div className="card p-10 text-center sm:p-14">
            <p className="text-lg font-semibold">{q || theme ? "No stories match that yet" : tab === "picked" ? "No stories picked yet" : "Be the first to share a story"}</p>
            <p className="mx-auto mt-2 max-w-md text-sm text-white/50">Every series starts with something that really happened. Need a nudge? Try one of these.</p>
            <div className="mx-auto mt-6 flex max-w-2xl flex-wrap justify-center gap-2">
              {PROMPTS.slice(0, 6).map((p) => (
                <Link key={p} href={`/stories/new?prompt=${encodeURIComponent(p)}`} className="rounded-full border border-white/10 px-3.5 py-1.5 text-sm text-white/70 transition-colors hover:border-white/30 hover:text-white">{p}</Link>
              ))}
            </div>
            <Link href="/stories/new" className="btn btn-brand btn-sm mt-7 gap-2">Start writing <ArrowRight size={16} /></Link>
          </div>
        )}
      </div>
    </div>
  );
}
