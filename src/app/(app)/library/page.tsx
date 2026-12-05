import { PageHero } from "@/components/page-hero";
import Link from "next/link";
import { Card } from "@/components/browse/card";
import { toCard } from "@/lib/cards";
import { continueWatching, myListSeries, unlockedSeries, withMatch } from "@/lib/catalog";
import { requireViewer } from "@/lib/session";
import { cn } from "@/lib/utils";

export const metadata = { title: "My List" };

const TABS = [
  ["saved", "Saved"],
  ["history", "Watching"],
  ["unlocked", "Unlocked"],
] as const;

export default async function Library({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const v = await requireViewer("/library");
  const tab = (await searchParams).tab ?? "saved";
  const saved = tab === "saved" ? await withMatch(v.id, await myListSeries(v.id)) : [];
  const history = tab === "history" ? await continueWatching(v.id) : [];
  const unlocked = tab === "unlocked" ? await unlockedSeries(v.id) : [];
  const empty = (t: string, d: string) => (
    <div className="card mt-6 p-12 text-center">
      <p className="font-semibold">{t}</p>
      <p className="mt-1 text-sm text-mute">{d}</p>
      <Link href="/" className="btn btn-brand btn-sm mt-5">Browse series</Link>
    </div>
  );
  const grid = "mt-6 grid grid-cols-1 gap-x-2.5 gap-y-5 sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-5";
  const card = "w-full";
  return (
    <div>
      <PageHero eyebrow="Library" title={<>My <span className="text-white/40">List.</span></>} className="pb-6 pt-6 sm:pb-8 sm:pt-10" />
      <div className="flex gap-6 border-b border-white/8">
        {TABS.map(([k, l]) => (
          <Link key={k} href={`/library?tab=${k}`} className={cn("-mb-px border-b-2 pb-3 text-[15px] font-medium transition-colors", tab === k ? "border-accent text-white" : "border-transparent text-white/56 hover:text-white")}>{l}</Link>
        ))}
      </div>
      {tab === "saved" && (saved.length ? <div className={grid}>{saved.map((s) => <Card key={s.id} it={toCard(s)} className={card} />)}</div> : empty("Nothing saved yet", "Tap + on any series to keep it here."))}
      {tab === "history" && (history.length ? <div className={grid}>{history.map((h) => <Card key={h.series.id} it={toCard(h.series, { episode: h.episodeNumber, progress: h.progress })} className={card} />)}</div> : empty("You haven't started anything", "Your watch history shows up here."))}
      {tab === "unlocked" && (unlocked.length ? <div className={grid}>{unlocked.map((s) => <Card key={s.id} it={toCard(s)} className={card} />)}</div> : empty("No unlocked episodes yet", "Episodes you unlock with coins stay yours forever."))}
    </div>
  );
}
