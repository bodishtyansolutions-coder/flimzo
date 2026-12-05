import Link from "next/link";
import { asc, desc } from "drizzle-orm";
import { getDb, schema as s } from "@/lib/db";
import { requireAdmin } from "@/lib/session";
import { libraryStats } from "@/lib/studio-data";
import { runReleases } from "@/lib/catalog";
import { NewSeriesButton } from "@/components/studio/manage";
import { StatusBadge } from "@/components/studio/ui";
import { STATUS_META } from "@/lib/studio-meta";
import { Search, Star, Eye } from "@/components/icons";
import { cn, compact } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata = { title: "Theater Suite" };

export default async function Studio({ searchParams }: { searchParams: Promise<{ status?: string; q?: string; sort?: string; deleted?: string }> }) {
  await requireAdmin();
  await runReleases(true);
  const { status = "all", q = "", sort = "updated", deleted } = await searchParams;
  const db = await getDb();
  const all = await db.select().from(s.series).orderBy(sort === "title" ? asc(s.series.title) : desc(s.series.updatedAt));
  const stats = await libraryStats(all.map((x) => x.id));
  const counts = Object.fromEntries(Object.keys(STATUS_META).map((k) => [k, all.filter((x) => x.status === k).length]));
  let list = all.filter((x) => (status === "all" || x.status === status) && (!q || x.title.toLowerCase().includes(q.toLowerCase())));
  if (sort === "views") list = [...list].sort((a, b) => (stats.get(b.id)?.views7 ?? 0) - (stats.get(a.id)?.views7 ?? 0));
  const totalEps = [...stats.values()].reduce((a, x) => a + x.eps, 0);
  const qs = (o: Record<string, string>) => "?" + new URLSearchParams({ status, q, sort, ...o }).toString();
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Theater Suite</p>
          <h1 className="mt-2 text-[2.2rem] font-semibold leading-none tracking-[-0.04em]">Your catalog</h1>
          <p className="mt-2 text-sm text-white/56">{all.length} series · {totalEps.toLocaleString()} episodes. Everything here is what the platform shows.</p>
        </div>
        <div className="flex gap-2">
          <Link href="/admin/studio/placements" className="btn btn-glass btn-sm gap-1.5"><Star size={15} /> Placements</Link>
          <NewSeriesButton />
        </div>
      </header>
      {deleted && <p className="rounded-[12px] border border-white/10 bg-white/[0.03] px-4 py-3 text-sm text-white/70">Series deleted.</p>}

      <div className="flex flex-wrap items-center gap-2">
        {[["all", `All ${all.length}`], ...Object.entries(STATUS_META).map(([k, m]) => [k, `${m.label} ${counts[k]}`])].map(([k, l]) => (
          <Link key={k} href={qs({ status: k })} className={cn("rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors", status === k ? "bg-white text-black" : "bg-white/[0.06] text-white/70 hover:text-white")}>{l}</Link>
        ))}
        <form className="ml-auto flex items-center gap-2">
          <input type="hidden" name="status" value={status} />
          <label className="flex h-10 items-center gap-2 rounded-[10px] border border-white/10 bg-white/[0.03] px-3">
            <Search size={16} className="text-white/50" />
            <input name="q" defaultValue={q} placeholder="Search titles" className="w-44 bg-transparent text-sm outline-none" />
          </label>
          <select name="sort" defaultValue={sort} className="h-10 rounded-[10px] border border-white/10 bg-black px-3 text-sm">
            <option value="updated">Recently edited</option>
            <option value="views">Most watched (7d)</option>
            <option value="title">A to Z</option>
          </select>
          <button className="btn btn-glass btn-sm h-10">Apply</button>
        </form>
      </div>

      {list.length === 0 && <p className="rounded-[18px] border border-white/8 p-12 text-center text-white/50">No series here yet.</p>}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5 2xl:grid-cols-7">
        {list.map((x) => {
          const st = stats.get(x.id)!;
          return (
            <Link key={x.id} href={`/admin/studio/${x.id}`} className="group overflow-hidden rounded-[16px] border border-white/8 bg-[#070709] transition-colors hover:border-white/25">
              <div className="relative aspect-[2/3] overflow-hidden" style={{ background: `radial-gradient(120% 80% at 20% 0%, ${x.accent}55, transparent 60%), #111` }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {x.poster && <img src={x.poster} alt="" className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" />}
                {!x.poster && <span className="absolute inset-0 grid place-items-center p-4 text-center text-sm font-semibold uppercase text-white/60">{x.title}<br /><span className="mt-2 text-[11px] font-normal normal-case text-white/40">No poster yet</span></span>}
                <div className="absolute left-2 top-2"><StatusBadge status={x.status} /></div>
                <div className="absolute right-2 top-2 flex gap-1">
                  {x.heroOrder != null && <span className="rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-semibold">Hero {x.heroOrder}</span>}
                  {x.top10Pin != null && <span className="rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-semibold">Top {x.top10Pin}</span>}
                </div>
              </div>
              <div className="p-3">
                <p className="truncate font-semibold">{x.title}</p>
                <p className="mt-1 flex items-center gap-2 text-xs text-white/50">
                  <span>{st.live}/{st.eps} eps</span>
                  <span className="flex items-center gap-1"><Eye size={12} /> {compact(st.views7)}</span>
                  {x.status === "coming_soon" ? <span>{st.reminders} waiting</span> : <span>{st.list} saved</span>}
                </p>
                {(x.status === "scheduled" || x.status === "coming_soon") && x.releaseAt && <p className="mt-1 text-[11px] text-[#f5c451]">Out {x.releaseAt.toLocaleDateString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</p>}
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
