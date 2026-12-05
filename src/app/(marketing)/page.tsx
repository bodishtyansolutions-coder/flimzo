import Link from "next/link";
import { sql } from "drizzle-orm";
import { Showcase } from "@/components/browse/showcase";
import { Rail } from "@/components/browse/rail";
import { Card } from "@/components/browse/card";
import { ComingSoonRail } from "@/components/browse/soon";
import { FinalCta, Story } from "@/components/browse/story";
import { becauseYouWatched, collectionsFor, heroLineup, comingSoon, continueWatching, listSeries, newFromYourList, streakInfo, topTen, withMatch } from "@/lib/catalog";
import { Welcome } from "@/components/browse/welcome";
import { ResumeHero } from "@/components/browse/resume";
import { getViewer } from "@/lib/session";
import { getWallet } from "@/lib/wallet";
import { getDb, schema as s } from "@/lib/db";
import { PRODUCTS } from "@/lib/products";
import { money } from "@/lib/utils";
import { toCard } from "@/lib/cards";
import { dailyStories } from "@/lib/stories";
import { Stories } from "@/components/stories/stories";
import { TalesBand } from "@/components/tales/band";
import { listTales, weekCount } from "@/lib/tales";

export default async function Browse() {
  const v = await getViewer();
  const uid = v?.id ?? null;
  const all = await withMatch(uid, await listSeries());
  const byId = new Map(all.map((x) => [x.id, x]));
  const featured = heroLineup(all).slice(0, 8);
  const curated = await collectionsFor(v ? "members" : "guests");
  const curatedRails = curated.map((c) => (
    <Rail key={c.id} title={c.title}>
      {c.series.map((x) => <Card key={x.id} it={toCard(byId.get(x.id) ?? x)} />)}
    </Rail>
  ));
  const top = (await topTen()).map((x) => byId.get(x.id) ?? x);
  const newest = [...all].sort((a, b) => +b.createdAt - +a.createdAt);
  const forYou = [...all].sort((a, b) => (b.match ?? 0) - (a.match ?? 0));
  const cw = uid ? await continueWatching(uid) : [];
  const byw = uid ? await becauseYouWatched(uid) : null;
  const pass = uid ? (await getWallet(uid)).passActive : false;
  const soon = await comingSoon();
  const storiesRow = <Stories stories={await dailyStories()} />;
  const [bandTales, bandWeek] = await Promise.all([listTales({ limit: 8 }), weekCount()]);
  const talesBand = <TalesBand tales={bandTales} week={bandWeek} />;
  const db = await getDb();
  const waits = await db.select({ id: s.reminder.seriesId, n: sql<number>`count(*)::int` }).from(s.reminder).groupBy(s.reminder.seriesId);
  const waitMap = new Map(waits.map((w) => [w.id, Number(w.n)]));
  const week = PRODUCTS.find((p) => p.id === "pass_week")!;
  const soonRail = (
    <ComingSoonRail items={soon.map((x) => ({ id: x.id, slug: x.slug, title: x.title, poster: x.poster, accent: x.accent, releaseAt: x.releaseAt, waiting: waitMap.get(x.id) ?? 0 }))} />
  );
  const genreRails = ["Romance", "Thriller", "Fantasy", "Revenge"].map((g) => {
    const list = all.filter((x) => x.genres.includes(g));
    return list.length > 1 ? (
      <Rail key={g} title={g} href={`/discover?genre=${g}`}>
        {list.map((x) => <Card key={x.id} it={toCard(x)} />)}
      </Rail>
    ) : null;
  });

  if (v) {
    const wallet = await getWallet(v.id);
    const streak = await streakInfo(v.id);
    const fresh = await newFromYourList(v.id);
    const [lead, ...restCw] = cw;
    const leadSeries = lead ? byId.get(lead.series.id) ?? lead.series : null;
    const epLen = 90;
    return (
      <>
        <Welcome name={v.name} coins={wallet.total} pass={wallet.passActive} streak={streak.streak} checkedToday={streak.checkedToday} />
        {lead && leadSeries ? (
          <ResumeHero
            it={toCard(leadSeries, { episode: lead.episodeNumber, progress: lead.progress })}
            total={leadSeries.episodeCount}
            minutesLeft={Math.ceil(((1 - lead.progress) * epLen) / 60)}
          />
        ) : (
          <Showcase slides={featured.map((x) => toCard(x))} />
        )}

        {storiesRow}

        {restCw.length > 0 && (
          <Rail title="Continue watching">
            {restCw.map((c) => <Card key={c.series.id} it={toCard(byId.get(c.series.id) ?? c.series, { episode: c.episodeNumber, progress: c.progress })} />)}
          </Rail>
        )}

        {fresh.length > 0 && (
          <Rail title="New episodes from your list" href="/library">
            {fresh.map((f) => <Card key={f.series.id} it={{ ...toCard(byId.get(f.series.id) ?? f.series), tags: [`Ep ${f.newest} out now`] }} />)}
          </Rail>
        )}

        {curatedRails}

        <Rail title="Top picks for you" href="/discover">
          {forYou.map((x) => <Card key={x.id} it={toCard(x)} />)}
        </Rail>

        {byw && (
          <Rail title={`Because you watched ${byw.seed.title}`}>
            {byw.recs.map((x) => <Card key={x.id} it={toCard(byId.get(x.id) ?? x)} />)}
          </Rail>
        )}

        <Rail title="Top 10 today" href="/discover?sort=popular">
          {top.map((x, k) => <Card key={x.id} it={{ ...toCard(x), tags: [`Top ${k + 1}`] }} />)}
        </Rail>

        <Rail title="New on Flimza" href="/discover?sort=new">
          {newest.map((x) => <Card key={x.id} it={toCard(x)} tall />)}
        </Rail>

        {soonRail}
        {talesBand}
        {genreRails}

        {!pass && (
          <section className="px-page mt-20">
            <div className="relative overflow-hidden rounded-[24px] border border-white/8 bg-[#070709] p-8 sm:p-12">
              <div className="pointer-events-none absolute -right-40 -top-48 size-[520px] rounded-full bg-[radial-gradient(closest-side,rgba(0,87,255,0.28),transparent)]" />
              <div className="relative flex flex-col items-start justify-between gap-8 md:flex-row md:items-end">
                <div>
                  <p className="eyebrow">Flimza Pass</p>
                  <h2 className="mt-3 max-w-xl text-balance text-3xl font-semibold tracking-[-0.04em] sm:text-5xl">Every series. Every episode. One pass.</h2>
                  <p className="mt-3 text-white/56">No coins, no waiting. Cancel anytime.</p>
                </div>
                <div className="flex flex-col items-start gap-2 md:items-end">
                  <Link href="/pricing" className="btn btn-brand h-12 px-7">
                    Try a week for {money(week.kind === "pass" ? week.introCents ?? week.priceCents : 0)}
                  </Link>
                  <p className="text-xs text-white/40">then {money(week.priceCents)} a week</p>
                </div>
              </div>
            </div>
          </section>
        )}
      </>
    );
  }

  return (
    <>
      <Showcase slides={featured.map((x) => toCard(x))} />

      {storiesRow}

      <Rail title="Top 10 today" href="/discover?sort=popular">
        {top.map((x, k) => <Card key={x.id} it={{ ...toCard(x), tags: [`Top ${k + 1}`] }} />)}
      </Rail>

      {curatedRails}

      <Story
        art={all.slice(0, 8).map((x) => ({ slug: x.slug, title: x.title, poster: x.poster, accent: x.accent }))}
        seriesCount={all.length}
        episodeCount={all.reduce((a, x) => a + x.episodeCount, 0)}
      />

      <Rail title="New on Flimza" href="/discover?sort=new">
        {newest.map((x) => <Card key={x.id} it={toCard(x)} tall />)}
      </Rail>

      {soonRail}

      {talesBand}

      <Rail title="Popular on Flimza" href="/discover">
        {forYou.map((x) => <Card key={x.id} it={toCard(x)} />)}
      </Rail>

      {genreRails}

      <FinalCta />
    </>
  );
}
