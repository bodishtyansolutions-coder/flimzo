import { PageHero } from "@/components/page-hero";
import Link from "next/link";
import { Search } from "@/components/icons";
import { Card } from "@/components/browse/card";
import { toCard } from "@/lib/cards";
import { allGenres, listSeries, withMatch } from "@/lib/catalog";
import { getViewer } from "@/lib/session";
import { cn } from "@/lib/utils";

export const metadata = { title: "Catalog" };

const SORTS = [
  ["popular", "Popular"],
  ["new", "Newest"],
  ["az", "A to Z"],
] as const;

export default async function Discover({ searchParams }: { searchParams: Promise<{ q?: string; genre?: string; sort?: "new" | "popular" | "az" }> }) {
  const sp = await searchParams;
  const v = await getViewer();
  const genres = await allGenres();
  const sort = sp.sort ?? "popular";
  const results = await withMatch(v?.id ?? null, await listSeries({ q: sp.q, genre: sp.genre, sort, includeSoon: true }));
  const qs = (o: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const merged = { q: sp.q, genre: sp.genre, sort, ...o };
    Object.entries(merged).forEach(([k, val]) => val && p.set(k, val));
    return `/discover?${p.toString()}`;
  };
  return (
    <div>
      <PageHero eyebrow="Catalog" title={<>Find your next <span className="text-white/40">obsession.</span></>} className="pb-6 pt-6 sm:pb-8 sm:pt-10" />
      <form action="/discover" className="max-w-xl">
        {sp.genre && <input type="hidden" name="genre" value={sp.genre} />}
        <label className="flex h-12 items-center gap-3 rounded-[12px] border border-white/12 bg-white/[0.02] px-4 transition focus-within:border-accent focus-within:shadow-[0_0_0_4px_rgba(0,87,255,0.16)]">
          <Search size={18} className="text-white/56" />
          <input name="q" defaultValue={sp.q} placeholder="Search series, genres, stories" className="w-full bg-transparent text-[15px] outline-none placeholder:text-white/40" />
        </label>
      </form>
      <div className="no-scrollbar mt-5 flex gap-2 overflow-x-auto">
        <Link href={qs({ genre: undefined })} className={cn("pill h-9 shrink-0 px-4", !sp.genre ? "bg-white text-black" : "hover:bg-white/20")}>All</Link>
        {genres.map((g) => (
          <Link key={g} href={qs({ genre: g })} className={cn("pill h-9 shrink-0 px-4", sp.genre === g ? "bg-white text-black" : "hover:bg-white/20")}>{g}</Link>
        ))}
      </div>
      <div className="mt-8 flex items-center justify-between">
        <p className="text-sm text-white/56">
          {results.length} series
          {sp.q ? ` for "${sp.q}"` : ""}
          {sp.genre ? ` in ${sp.genre}` : ""}
        </p>
        <div className="flex gap-5">
          {SORTS.map(([k, l]) => (
            <Link key={k} href={qs({ sort: k })} className={cn("text-[15px] font-medium transition-colors", sort === k ? "text-white" : "text-white/45 hover:text-white")}>{l}</Link>
          ))}
        </div>
      </div>
      {results.length === 0 ? (
        <div className="card mt-6 p-12 text-center">
          <p className="font-semibold">Nothing found</p>
          <p className="mt-1 text-sm text-white/56">Try another word or genre.</p>
        </div>
      ) : (
        <div className="mt-5 grid grid-cols-1 gap-x-2.5 gap-y-5 sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-5">
          {results.map((x) => <Card key={x.id} it={toCard(x)} className="w-full" />)}
        </div>
      )}
    </div>
  );
}
