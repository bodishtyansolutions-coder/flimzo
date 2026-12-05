import Link from "next/link";
import { PageHero } from "@/components/page-hero";
import { EarningsCalculator } from "@/components/partners/calculator";
import { getViewer } from "@/lib/session";
import { getAffiliateForUser, getAffiliateSettings } from "@/lib/affiliate";
import { getProduct } from "@/lib/products";
import { money } from "@/lib/utils";

export const metadata = {
  title: "Partner Program: earn 50% for life",
  description: "Share Flimza with your audience. They get their first month free, you earn 50% of everything they pay, for as long as they stay.",
};

export default async function Partners() {
  const [v, settings] = await Promise.all([getViewer(), getAffiliateSettings()]);
  const mine = v ? await getAffiliateForUser(v.id) : null;
  const month = getProduct("pass_month")!;
  const cta = mine ? { href: "/partners/dashboard", label: mine.status === "approved" ? "Open your dashboard" : "Check your application" } : { href: v ? "/partners/apply" : "/signup?next=/partners/apply", label: "Apply now" };
  const rate = settings.rate;

  const steps = [
    ["Apply in two minutes", "Tell us who you are and where your audience lives. We review every application by hand, usually within 2 business days."],
    ["Get your own page", `Pick a short link like flimza.com/maya. It opens a page made for your audience, with your name on it and their free month ready to claim.`],
    ["Earn every month", `Your fans watch free for ${settings.trialDays} days. From their first paid month, ${rate}% of everything they pay is yours, for life.`],
  ];
  const perks = [
    [`${rate}%`, "of every payment, for life"],
    [`${settings.trialDays} days`, "free for your audience"],
    [`${settings.cookieDays} days`, "to sign up after a click"],
    [money(settings.minPayoutCents).replace(".00", ""), "minimum monthly payout"],
  ];
  const faq = [
    ["What exactly do I earn?", `${rate}% of every payment your referred viewers make: Flimza Pass renewals and coin packs, for as long as they keep their account. Their free first month earns nothing because nobody pays for it; from the first paid month onwards you get your share.`],
    ["How long do people have to sign up?", `We remember your link for ${settings.cookieDays} days. If someone visits your page today and creates an account within ${settings.cookieDays} days, they're yours. Once they sign up, they're tied to you for life.`],
    ["What does my audience get?", `Their first ${settings.trialDays} days of Flimza Pass free: every episode of every series. A card is needed to start the trial and the plan renews at ${money(month.priceCents)} a month unless they cancel before it ends.`],
    ["When and how do I get paid?", `Commissions unlock ${settings.holdDays} days after each payment (our refund window). Once you have ${money(settings.minPayoutCents)} unlocked, we pay you at the start of the next month by PayPal or Wise.`],
    ["Can I use other links than my page?", "Yes. Add ?via=yourname to any Flimza link, for example a specific series, and it counts for you."],
    ["What isn't allowed?", "Paid ads on Flimza brand names, coupon and cashback sites, misleading claims and signing yourself up. The full rules are in the partner terms."],
  ];

  return (
    <div className="px-page mx-auto max-w-[1200px]">
      <PageHero
        eyebrow="Flimza Partner Program"
        title={<>Earn {rate}% of every payment. <span className="text-white/40">For life.</span></>}
        sub={`Share Flimza with your audience. They get their first month of Flimza Pass free, you earn ${rate}% of everything they pay for as long as they stay.`}
      >
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <Link href={cta.href} className="btn btn-brand h-12 px-7">{cta.label}</Link>
          <a href="#how" className="btn btn-glass h-12 px-6">How it works</a>
        </div>
      </PageHero>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {perks.map(([n, l]) => (
          <div key={l} className="card p-7">
            <p className="text-5xl font-semibold tracking-[-0.05em]">{n}</p>
            <p className="mt-2 text-sm text-white/50">{l}</p>
          </div>
        ))}
      </section>

      <section id="how" className="mt-24 scroll-mt-24">
        <p className="eyebrow">How it works</p>
        <h2 className="mt-3 text-3xl font-semibold tracking-[-0.04em] sm:text-4xl">Three steps. Then it pays every month.</h2>
        <div className="mt-8 grid gap-3 lg:grid-cols-3">
          {steps.map(([t, d], i) => (
            <div key={t} className="card p-7">
              <span className="grid size-9 place-items-center rounded-full bg-[image:var(--brand-gradient)] text-sm font-semibold">{i + 1}</span>
              <p className="mt-5 text-lg font-semibold">{t}</p>
              <p className="mt-2 text-sm leading-relaxed text-white/56">{d}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-24 grid items-center gap-12 lg:grid-cols-[0.9fr_1.1fr]">
        <div>
          <p className="eyebrow">Your own page</p>
          <h2 className="mt-3 text-3xl font-semibold tracking-[-0.04em] sm:text-4xl">A page with your name on it.</h2>
          <p className="mt-4 max-w-md leading-relaxed text-white/56">
            Every partner gets a short, easy to remember link. When your audience opens it, Flimza greets them by your name, shows your note and hands them their free month. It loads instantly, even on a slow phone.
          </p>
          <ul className="mt-6 space-y-2 text-sm text-white/70">
            <li>flimza.com/<b className="text-white">yourname</b></li>
            <li>Your photo and a personal note you can change anytime</li>
            <li>Works in bios, stories, videos and QR codes</li>
          </ul>
        </div>
        <div className="overflow-hidden rounded-[20px] border border-white/10 bg-[#070709] shadow-[0_40px_120px_-40px_rgba(0,87,255,0.6)]">
          <div className="flex items-center gap-2 border-b border-white/[0.06] px-4 py-3">
            <span className="size-2.5 rounded-full bg-white/15" /><span className="size-2.5 rounded-full bg-white/15" /><span className="size-2.5 rounded-full bg-white/15" />
            <span className="ml-3 rounded-full bg-white/[0.06] px-3 py-1 text-xs text-white/60">flimza.com/maya</span>
          </div>
          <div className="relative p-8 sm:p-10">
            <div aria-hidden className="absolute -right-20 -top-20 size-72 rounded-full bg-[radial-gradient(closest-side,rgba(0,87,255,0.35),transparent)]" />
            <div className="relative inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] py-1 pl-1 pr-3 text-xs text-white/80">
              <span className="grid size-6 place-items-center rounded-full bg-[image:var(--brand-gradient)] text-[10px] font-semibold">MR</span> Invited by <b>Maya Reyes</b>
            </div>
            <p className="relative mt-5 text-4xl font-semibold leading-[0.98] tracking-[-0.045em] sm:text-5xl">Welcome, Maya&apos;s<br /><span className="text-white/45">community.</span></p>
            <p className="relative mt-4 max-w-sm text-sm text-white/56">The series I can&apos;t stop watching. Your first month is on me.</p>
            <span className="relative mt-6 inline-flex h-11 items-center rounded-full bg-accent px-6 text-sm font-semibold">Start your free month</span>
          </div>
        </div>
      </section>

      <section className="mt-24">
        <p className="eyebrow">Earnings calculator</p>
        <h2 className="mt-3 mb-8 text-3xl font-semibold tracking-[-0.04em] sm:text-4xl">See what your audience is worth.</h2>
        <EarningsCalculator rate={rate} monthCents={month.priceCents} />
      </section>

      <section className="mt-24 grid gap-10 lg:grid-cols-[0.8fr_1.2fr]">
        <div>
          <p className="eyebrow">Who it&apos;s for</p>
          <h2 className="mt-3 text-3xl font-semibold tracking-[-0.04em] sm:text-4xl">Made for people who love a good story.</h2>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {[
            ["Creators", "TikTok, Reels and Shorts creators who talk about drama, romance and stories."],
            ["Reviewers", "Bloggers, newsletters and podcasts that recommend what to watch."],
            ["Communities", "Fan pages, Discord servers and groups that binge together."],
            ["Media", "Entertainment sites and apps that want a long-term revenue stream."],
          ].map(([t, d]) => (
            <div key={t} className="card p-6">
              <p className="font-semibold">{t}</p>
              <p className="mt-2 text-sm leading-relaxed text-white/56">{d}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-24">
        <p className="eyebrow">Questions</p>
        <h2 className="mt-3 text-3xl font-semibold tracking-[-0.04em] sm:text-4xl">Good to know.</h2>
        <div className="mt-8 divide-y divide-white/[0.06] rounded-[20px] border border-white/[0.08]">
          {faq.map(([q, a]) => (
            <details key={q} className="group px-6 py-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">
                {q}
                <span className="text-white/40 transition group-open:rotate-45">+</span>
              </summary>
              <p className="mt-3 max-w-3xl text-sm leading-relaxed text-white/56">{a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="mt-24 mb-8 card flex flex-wrap items-center justify-between gap-6 bg-[linear-gradient(120deg,rgba(0,87,255,0.18),#070709_60%)] p-8 sm:p-12">
        <div>
          <p className="text-3xl font-semibold tracking-[-0.04em] sm:text-4xl">Ready to earn {rate}% for life?</p>
          <p className="mt-2 text-white/56">It takes two minutes. <Link href="/partners/terms" className="underline underline-offset-2">Read the partner terms</Link>.</p>
        </div>
        <Link href={cta.href} className="btn btn-brand h-12 px-7">{cta.label}</Link>
      </section>
    </div>
  );
}
