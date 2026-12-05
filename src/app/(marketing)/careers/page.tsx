import { PageHero } from "@/components/page-hero";
import { COMPANY } from "@/lib/env";

export const metadata = { title: "Careers" };

const TEAMS = [
  ["Engineering", "Web and mobile apps, video delivery, payments and the data behind recommendations."],
  ["Content", "Finding, developing and producing vertical series that people can't stop watching."],
  ["Growth", "Getting the right series in front of the right people, and keeping them around."],
  ["Community and support", "Looking after viewers, moderating comments, and being the voice of Flimzo."],
];

export default function Careers() {
  return (
    <div className="px-page mx-auto max-w-[1200px]">
      <PageHero eyebrow="Careers" title={<>Build the next <span className="text-white/40">format of TV.</span></>} sub="We're a small team that ships fast and cares about craft. We hire people who love stories and love building." />
      <div className="grid gap-3 sm:grid-cols-2">
        {TEAMS.map(([t, d]) => (
          <div key={t} className="card p-7">
            <p className="text-lg font-semibold">{t}</p>
            <p className="mt-2 text-sm leading-relaxed text-white/56">{d}</p>
          </div>
        ))}
      </div>
      <section className="card mt-8 p-8 text-center sm:p-12">
        <p className="eyebrow">Open roles</p>
        <h2 className="mt-3 text-2xl font-semibold tracking-[-0.03em] sm:text-3xl">No open roles right now.</h2>
        <p className="mx-auto mt-3 max-w-md text-sm text-white/56">We still read every note. Tell us what you&apos;d build at Flimzo and send a link to your work.</p>
        <a href={`mailto:careers@${COMPANY.domain}?subject=Working%20at%20Flimzo`} className="btn btn-brand mt-6">careers@{COMPANY.domain}</a>
      </section>
    </div>
  );
}
