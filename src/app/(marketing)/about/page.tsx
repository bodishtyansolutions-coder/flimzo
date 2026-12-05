import Link from "next/link";
import { count } from "drizzle-orm";
import { PageHero } from "@/components/page-hero";
import { getDb, schema as s } from "@/lib/db";
import { COMPANY } from "@/lib/env";

// reads live settings from the database, so it is rendered on each visit, not at build time
export const dynamic = "force-dynamic";

export const metadata = { title: "About", description: "Flimzo makes vertical series for the screen in your hand." };

const VALUES = [
  ["Story first", "Every episode earns the next one. Hooks, cliffhangers, no filler."],
  ["Made for your phone", "Vertical frames, 90-second episodes, sound-on drama you can watch anywhere."],
  ["Fair to fans", "The first episodes of every series are free. You only pay for what keeps you hooked."],
  ["Respect for your time", "No ads interrupting episodes, ever."],
];

export default async function About() {
  const db = await getDb();
  const [{ n: series }] = await db.select({ n: count() }).from(s.series);
  const [{ n: eps }] = await db.select({ n: count() }).from(s.episode);
  return (
    <div className="px-page mx-auto max-w-[1200px]">
      <PageHero eyebrow="About Flimzo" title={<>Cinema, re-cut for <span className="text-white/40">the screen in your hand.</span></>} sub="Flimzo is a streaming service for vertical series: big stories told in episodes of about 90 seconds, made to be watched on a phone." />
      <section className="grid gap-3 sm:grid-cols-3">
        {[[String(series), "series"], [String(eps), "episodes"], ["90s", "average episode"]].map(([n, l]) => (
          <div key={l} className="card p-7">
            <p className="text-5xl font-semibold tracking-[-0.05em]">{n}</p>
            <p className="mt-2 text-sm text-white/50">{l}</p>
          </div>
        ))}
      </section>
      <section className="mt-20 grid gap-10 lg:grid-cols-[1fr_1.2fr]">
        <div>
          <p className="eyebrow">What we believe</p>
          <h2 className="mt-3 text-3xl font-semibold tracking-[-0.04em] sm:text-4xl">A new format deserves its own home.</h2>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {VALUES.map(([t, d]) => (
            <div key={t} className="card p-6">
              <p className="font-semibold">{t}</p>
              <p className="mt-2 text-sm leading-relaxed text-white/56">{d}</p>
            </div>
          ))}
        </div>
      </section>
      <section className="mt-20 card flex flex-wrap items-end justify-between gap-6 p-8 sm:p-10">
        <div>
          <p className="eyebrow">Company</p>
          <p className="mt-3 text-xl font-semibold">{COMPANY.legalName}</p>
          <p className="mt-1 text-sm text-white/56">{COMPANY.address.join(", ")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/careers" className="btn btn-glass">Careers</Link>
          <Link href="/press" className="btn btn-glass">Press</Link>
          <Link href="/contact" className="btn btn-brand">Contact us</Link>
        </div>
      </section>
    </div>
  );
}
