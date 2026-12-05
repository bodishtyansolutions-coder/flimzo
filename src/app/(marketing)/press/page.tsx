import { PageHero } from "@/components/page-hero";
import { Wordmark } from "@/components/logo";
import { COMPANY } from "@/lib/env";

export const metadata = { title: "Press" };

export default function Press() {
  return (
    <div className="px-page mx-auto max-w-[1200px]">
      <PageHero eyebrow="Press" title={<>Writing about <span className="text-white/40">Flimzo?</span></>} sub="Here's what you need. For interviews, screeners or anything else, write to our press team." />
      <div className="grid gap-3 lg:grid-cols-3">
        <section className="card p-7 lg:col-span-2">
          <p className="eyebrow">Fact sheet</p>
          <dl className="mt-5 grid gap-x-8 gap-y-5 text-sm sm:grid-cols-2">
            {[
              ["What", "A streaming service for vertical series, with episodes of about 90 seconds."],
              ["Where", `Web at ${COMPANY.domain}, with iOS and Android apps on the way.`],
              ["Price", "The first 6 episodes of every series are free. Then coins per episode, or Flimzo Pass for everything."],
              ["Company", `${COMPANY.legalName}, ${COMPANY.address[1]}`],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="text-white/50">{k}</dt>
                <dd className="mt-1 leading-relaxed">{v}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section className="card flex flex-col justify-between p-7">
          <div>
            <p className="eyebrow">Brand</p>
            <div className="mt-5 grid h-32 place-items-center rounded-[14px] border border-white/8 bg-black"><Wordmark /></div>
            <p className="mt-4 text-sm text-white/56">Always lowercase. White on black, or black on white. Accent blue #0057FF.</p>
          </div>
          <a href="/icon.svg" download className="btn btn-glass btn-sm mt-5">Download icon</a>
        </section>
      </div>
      <section className="card mt-3 flex flex-wrap items-center justify-between gap-4 p-7">
        <p className="text-lg font-semibold">Press contact</p>
        <a href={`mailto:press@${COMPANY.domain}`} className="btn btn-brand">press@{COMPANY.domain}</a>
      </section>
    </div>
  );
}
