import Link from "next/link";
import { PageHero } from "@/components/page-hero";
import { Bars } from "@/components/admin/charts";
import { CopyLink, PageEditor, PayoutEditor } from "@/components/partners/dashboard-forms";
import { requireViewer } from "@/lib/session";
import { affiliateStats, commissionsFor, dailySeries, getAffiliateForUser, getAffiliateSettings, maskName, partnerUrl, payoutsFor, recentReferrals, shortPartnerUrl } from "@/lib/affiliate";
import { getProduct } from "@/lib/products";
import { cn, money, timeAgo } from "@/lib/utils";

export const metadata = { title: "Partner dashboard" };
export const dynamic = "force-dynamic";

const STATUS: Record<string, [string, string]> = {
  pending: ["In refund window", "text-warn"],
  approved: ["Unlocked", "text-good"],
  paid: ["Paid", "text-white/60"],
  void: ["Refunded", "text-bad"],
};

function Card({ title, children, className }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("card p-6", className)}>
      <h2 className="text-[15px] font-semibold">{title}</h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

export default async function PartnerDashboard({ searchParams }: { searchParams: Promise<{ applied?: string }> }) {
  const v = await requireViewer("/partners/dashboard");
  const sp = await searchParams;
  const [a, settings] = await Promise.all([getAffiliateForUser(v.id), getAffiliateSettings()]);

  if (!a)
    return (
      <div className="px-page mx-auto max-w-3xl pb-24">
        <PageHero eyebrow="Partner Program" title="You're not a partner yet." sub={`Earn ${settings.rate}% of every payment from the people you bring to Flimzo, for life.`}>
          <div className="mt-8 flex gap-3"><Link href="/partners/apply" className="btn btn-brand h-12 px-7">Apply now</Link><Link href="/partners" className="btn btn-glass h-12">Learn more</Link></div>
        </PageHero>
      </div>
    );

  if (a.status !== "approved") {
    const steps = [
      ["Application sent", true],
      [a.status === "rejected" ? "Not approved" : a.status === "paused" ? "Paused" : "In review", a.status !== "pending"],
      ["Your page goes live", false],
    ] as const;
    return (
      <div className="px-page mx-auto max-w-3xl pb-24">
        <PageHero
          eyebrow="Partner Program"
          title={a.status === "pending" ? (sp.applied ? <>Application sent. <span className="text-white/40">Thank you!</span></> : "We're reviewing your application.") : a.status === "paused" ? "Your partnership is paused." : "We couldn't approve it this time."}
          sub={a.status === "pending" ? "We review every application by hand and usually reply within 2 business days. You'll get an email and a notification as soon as we decide." : a.reviewNote || (a.status === "paused" ? "Your page is offline for now. Contact us if you have questions." : "You're welcome to apply again later.")}
        />
        <ol className="card divide-y divide-white/[0.06]">
          {steps.map(([t, done], i) => (
            <li key={t} className="flex items-center gap-4 px-6 py-5">
              <span className={cn("grid size-8 place-items-center rounded-full text-sm font-semibold", done ? "bg-accent" : i === 1 && a.status === "pending" ? "border border-accent text-accent" : "bg-white/[0.06] text-white/40")}>{done ? "✓" : i + 1}</span>
              <span className={cn("font-medium", !done && "text-white/60")}>{t}</span>
              {i === 1 && a.status === "pending" && <span className="ml-auto rounded-full bg-warn/15 px-2.5 py-0.5 text-xs font-semibold text-warn">Pending</span>}
            </li>
          ))}
        </ol>
        <div className="mt-6 card p-6 text-sm text-white/70">
          <p><span className="text-white/45">Requested link</span> <b className="ml-2 text-white">{shortPartnerUrl(a.handle)}</b></p>
          <p className="mt-2"><span className="text-white/45">Applied</span> <span className="ml-2">{timeAgo(a.createdAt)}</span></p>
        </div>
        {a.status === "rejected" && <Link href="/partners/apply" className="btn btn-brand mt-6">Apply again</Link>}
      </div>
    );
  }

  const [stats, days, refs, coms, pays] = await Promise.all([affiliateStats([a.id]), dailySeries(a.id, 30), recentReferrals(a.id, 12), commissionsFor(a.id, 20), payoutsFor(a.id)]);
  const st = stats.get(a.id)!;
  const rate = a.rate ?? settings.rate;
  const month = getProduct("pass_month")!;
  const nextPay = new Date();
  nextPay.setUTCMonth(nextPay.getUTCMonth() + 1, 1);
  const kpis = [
    ["Clicks", st.clicks30.toLocaleString(), `${st.clicks.toLocaleString()} all time`],
    ["Signups", st.signups.toLocaleString(), `${(st.conversion * 100).toFixed(1)}% of clicks`],
    ["Paying fans", st.paying.toLocaleString(), `${st.signups - st.paying} still free`],
    ["Earned", money(st.earnedCents), `${rate}% of ${money(st.revenueCents)}`],
  ];

  return (
    <div className="px-page mx-auto max-w-[1200px] pb-24">
      <PageHero eyebrow="Partner dashboard" title={<>Hi {a.displayName.split(/\s+/)[0]}. <span className="text-white/40">Here&apos;s how it&apos;s going.</span></>} sub={`You earn ${rate}% of every payment from the people you bring, for life. Their first month of Pass is free.`} />

      <section className="card bg-[linear-gradient(120deg,rgba(0,87,255,0.16),#070709_60%)] p-6 sm:p-8">
        <p className="eyebrow">Your link</p>
        <div className="mt-4"><CopyLink url={partnerUrl(a.handle)} short={shortPartnerUrl(a.handle)} /></div>
        <p className="mt-4 text-sm text-white/50">Tip: add <code className="rounded bg-white/10 px-1.5 py-0.5 text-white/80">?via={a.handle}</code> to any Flimzo link, like a series you&apos;re talking about, and it counts for you too.</p>
      </section>

      <section className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map(([l, n, sub]) => (
          <div key={l} className="card p-6">
            <p className="text-sm text-white/56">{l}{l === "Clicks" && <span className="text-white/35"> · 30 days</span>}</p>
            <p className="mt-2 text-4xl font-semibold tracking-[-0.04em] tabular-nums">{n}</p>
            <p className="mt-2 text-xs text-white/45">{sub}</p>
          </div>
        ))}
      </section>

      <section className="mt-3 grid gap-3 lg:grid-cols-[1.4fr_1fr]">
        <Card title="Clicks, last 30 days">
          <Bars data={days.map((d) => ({ day: d.day, value: d.clicks }))} label="Clicks per day" />
        </Card>
        <Card title="Your balance">
          <dl className="space-y-4">
            {[
              ["Ready to pay", st.availableCents, "text-good"],
              [`In the ${settings.holdDays}-day refund window`, st.pendingCents, "text-warn"],
              ["Paid to you", st.paidCents, "text-white"],
            ].map(([l, n, c]) => (
              <div key={l as string} className="flex items-baseline justify-between gap-4">
                <dt className="text-sm text-white/56">{l}</dt>
                <dd className={cn("text-2xl font-semibold tabular-nums tracking-tight", c as string)}>{money(n as number)}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-5 rounded-[12px] bg-white/[0.04] px-4 py-3 text-xs leading-relaxed text-white/56">
            {st.availableCents >= settings.minPayoutCents
              ? `You'll be paid ${money(st.availableCents)} around ${nextPay.toLocaleDateString("en-US", { month: "long", day: "numeric" })} to ${a.payoutEmail}.`
              : `Payouts go out monthly once you have ${money(settings.minPayoutCents)} ready. Each paying fan on Monthly Pass earns you about ${money(Math.floor((month.priceCents * rate) / 100))} a month.`}
          </p>
        </Card>
      </section>

      <section className="mt-3 grid gap-3 lg:grid-cols-2">
        <Card title="People you brought">
          {refs.length ? (
            <ul className="divide-y divide-white/[0.06] text-sm">
              {refs.map((r) => (
                <li key={r.userId} className="flex items-center justify-between gap-3 py-2.5">
                  <span>{maskName(r.name)}</span>
                  <span className="flex items-center gap-3 text-white/45">
                    <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", r.firstPaidAt ? "bg-good/15 text-good" : r.trialStartedAt ? "bg-accent/20 text-[#8fb3ff]" : "bg-white/[0.06] text-white/60")}>{r.firstPaidAt ? "Paying" : r.trialStartedAt ? "Free month" : "Signed up"}</span>
                    {timeAgo(r.createdAt)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-white/50">No signups yet. Share your link in your bio, a story or a video and they&apos;ll show up here.</p>
          )}
        </Card>
        <Card title="Commissions">
          {coms.length ? (
            <ul className="divide-y divide-white/[0.06] text-sm">
              {coms.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="text-white/70">{c.productId.startsWith("pass") ? "Flimzo Pass" : "Coin pack"} · {money(c.saleCents)}</span>
                  <span className="flex items-center gap-3">
                    <span className={cn("text-xs", STATUS[c.status]?.[1])}>{STATUS[c.status]?.[0] ?? c.status}</span>
                    <b className="tabular-nums">{money(c.amountCents)}</b>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-white/50">Your {rate}% share appears here as soon as someone you referred pays.</p>
          )}
        </Card>
      </section>

      <section className="mt-3 grid gap-3 lg:grid-cols-2">
        <Card title="Your page">
          <PageEditor displayName={a.displayName} headline={a.headline} avatarUrl={a.avatarUrl ?? ""} handle={a.handle} />
        </Card>
        <Card title="Payouts">
          <PayoutEditor method={a.payoutMethod} email={a.payoutEmail} />
          {pays.length > 0 && (
            <ul className="mt-6 divide-y divide-white/[0.06] border-t border-white/[0.06] text-sm">
              {pays.map((p) => (
                <li key={p.id} className="flex justify-between py-2.5"><span className="text-white/60">{new Date(p.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}{p.reference && ` · ${p.reference}`}</span><b className="tabular-nums">{money(p.amountCents)}</b></li>
              ))}
            </ul>
          )}
        </Card>
      </section>
      <p className="mt-8 text-center text-xs text-white/40">Questions? Email <a href="mailto:partners@flimzo.com" className="underline">partners@flimzo.com</a> · <Link href="/partners/terms" className="underline">Partner terms</Link></p>
    </div>
  );
}
