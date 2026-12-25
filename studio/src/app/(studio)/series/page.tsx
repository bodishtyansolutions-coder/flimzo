import type { Metadata } from "next";
import Link from "next/link";
import { asc } from "drizzle-orm";
import { NewSeries } from "@/components/series";
import { getDb, schema } from "@/lib/db";

export const metadata: Metadata = { title: "Series" };

export default async function SeriesList() {
  const db = await getDb();
  const all = await db.select().from(schema.series).orderBy(asc(schema.series.createdAt));
  const seasons = await db.select().from(schema.season);
  const episodes = await db.select({ seasonId: schema.episode.seasonId }).from(schema.episode);
  return (
    <div className="max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-xl font-semibold">Series</h1><NewSeries /></div>
      <ul className="mt-6 space-y-3">
        {all.map((s) => {
          const mine = seasons.filter((x) => x.seriesId === s.id);
          const planned = mine.reduce((n, x) => n + x.planned, 0);
          const made = episodes.filter((e) => mine.some((x) => x.id === e.seasonId)).length;
          return (
            <li key={s.id}><Link href={`/series/${s.id}`} className="panel flex flex-wrap items-end justify-between gap-4 p-5 transition-colors hover:border-white/25">
              <span className="min-w-0 flex-1 basis-72"><span className="block text-2xl font-semibold tracking-tight">{s.title}</span>{s.motto && <span className="mt-0.5 block text-soft">{s.motto}</span>}{s.logline && <span className="mt-2 line-clamp-2 max-w-prose text-mute">{s.logline}</span>}</span>
              <span className="num text-soft">{mine.length} {mine.length === 1 ? "season" : "seasons"}, {made} of {planned} episodes planned</span>
            </Link></li>
          );
        })}
      </ul>
    </div>
  );
}
