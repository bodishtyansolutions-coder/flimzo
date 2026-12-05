import Link from "next/link";
import { asc, eq, isNotNull } from "drizzle-orm";
import { getDb, schema as s } from "@/lib/db";
import { requireAdmin } from "@/lib/session";
import { topTen } from "@/lib/catalog";
import { HeroLineup, RowsManager } from "@/components/studio/manage";
import { Panel } from "@/components/studio/ui";
import { ArrowLeft } from "@/components/icons";

export const dynamic = "force-dynamic";
export const metadata = { title: "Placements" };

export default async function Placements() {
  await requireAdmin();
  const db = await getDb();
  const hero = await db.select().from(s.series).where(isNotNull(s.series.heroOrder)).orderBy(asc(s.series.heroOrder));
  const all = await db.select({ id: s.series.id, title: s.series.title, poster: s.series.poster, status: s.series.status }).from(s.series).orderBy(asc(s.series.title));
  const cols = await db.select().from(s.collection).orderBy(asc(s.collection.position));
  const items = await db.select().from(s.collectionItem).orderBy(asc(s.collectionItem.position));
  const top = await topTen();
  const boosted = await db.select({ id: s.series.id, title: s.series.title, boost: s.series.boost }).from(s.series).where(eq(s.series.status, "published"));
  return (
    <div className="space-y-6">
      <Link href="/admin/studio" className="inline-flex items-center gap-1.5 text-sm text-white/56 hover:text-white"><ArrowLeft size={15} /> Catalog</Link>
      <header>
        <p className="eyebrow">Theater Suite</p>
        <h1 className="mt-2 text-[2.2rem] font-semibold leading-none tracking-[-0.04em]">Placements</h1>
        <p className="mt-2 text-sm text-white/56">Decide what people see first on the landing and home pages.</p>
      </header>
      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          <HeroLineup items={hero.map((h) => ({ id: h.id, title: h.title, poster: h.poster, backdrop: h.backdrop }))} />
          <RowsManager rows={cols.map((c) => ({ id: c.id, title: c.title, placement: c.placement, visible: c.visible, items: items.filter((i) => i.collectionId === c.id).map((i) => i.seriesId) }))} all={all} />
        </div>
        <div className="space-y-6">
          <Panel title="Top 10 today" desc="Live ranking. Pinned ranks come from each series' Placement tab.">
            <ol className="space-y-1.5">
              {top.map((t, i) => (
                <li key={t.id} className="flex items-center gap-3 text-sm">
                  <span className="w-6 text-right font-mono text-white/40">{i + 1}</span>
                  <Link href={`/admin/studio/${t.id}?tab=placement`} className="min-w-0 flex-1 truncate hover:underline">{t.title}</Link>
                  {t.top10Pin != null && <span className="rounded-full bg-accent/20 px-2 py-px text-[10px] font-semibold text-[#8fb3ff]">pinned</span>}
                </li>
              ))}
            </ol>
          </Panel>
          <Panel title="Boosted" desc="Series with extra push in personal rows.">
            {boosted.filter((b) => b.boost > 0).length === 0 && <p className="text-sm text-white/40">Nothing boosted.</p>}
            <ul className="space-y-1.5">
              {boosted.filter((b) => b.boost > 0).sort((a, b) => b.boost - a.boost).map((b) => (
                <li key={b.id} className="flex items-center justify-between text-sm"><Link href={`/admin/studio/${b.id}?tab=placement`} className="truncate hover:underline">{b.title}</Link><span className="font-mono text-white/60">{b.boost}</span></li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>
    </div>
  );
}
