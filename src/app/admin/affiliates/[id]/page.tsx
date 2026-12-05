import Link from "next/link";
import { notFound } from "next/navigation";
import { eq, sql } from "drizzle-orm";
import { requireAdmin } from "@/lib/session";
import { getDb, schema as s } from "@/lib/db";
import { affiliateStats, commissionsFor, dailySeries, getAffiliateSettings, payoutsFor, recentReferrals, shortPartnerUrl } from "@/lib/affiliate";
import { AffNav } from "@/components/affiliates/nav";
import { DevTools, EditPartner, PayButton, ReviewPanel, VoidButton } from "@/components/affiliates/admin";
import { Bars, Kpi, Panel } from "@/components/admin/charts";
import { cn, money, timeAgo } from "@/lib/utils";
import { AFF_STATUS } from "@/lib/affiliate-meta";

export const dynamic = "force-dynamic";
export const metadata = { title: "Partner · Affiliate Suite" };

const COM: Record<string, [string, string]> = { pending: ["Refund window", "text-warn"], approved: ["Ready", "text-good"], paid: ["Paid", "text-white/60"], void: ["Void", "text-bad"] };

export default async function PartnerDetail({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const db = await getDb();
  const [a] = await db.select().from(s.affiliate).where(eq(s.affiliate.id, id));
  if (!a) notFound();
  const [settings, stats, days, refs, coms, pays, [{ pending }]] = await Promise.all([
    getAffiliateSettings(),
    affiliateStats([a.id]),
    dailySeries(a.id, 30),
    recentReferrals(a.id, 50),
    commissionsFor(a.id, 100),
    payoutsFor(a.id),
    db.select({ pending: sql<number>`count(*)::int` }).from(s.affiliate).where(eq(s.affiliate.status, "pending")),
  ]);
  const st = stats.get(a.id)!;
  const [label, cls] = AFF_STATUS[a.status] ?? [a.status, ""];
  const dev = process.env.NODE_ENV !== "production";

  return (
    <div className="space-y-6">
      <AffNav active="applications" pending={Number(pending)} />
      <div className="flex flex-wrap items-center gap-4">
        {a.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={a.avatarUrl} alt="" className="size-14 rounded-full object-cover" />
        ) : (
          <span className="grid size-14 place-items-center rounded-full bg-[image:var(--brand-gradient)] text-lg font-semibold">{a.displayName.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase()}</span>
        )}
        <div>
          <h2 className="flex items-center gap-3 text-2xl font-semibold tracking-[-0.03em]">{a.displayName} <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", cls)}>{label}</span></h2>
          <p className="text-sm text-white/50">{a.email} · applied {timeAgo(a.createdAt)}{a.reviewedBy && ` · reviewed by ${a.reviewedBy}`}</p>
        </div>
        {a.status === "approved" && <Link href={`/${a.handle}`} target="_blank" className="btn btn-glass btn-sm ml-auto">Open {shortPartnerUrl(a.handle)}</Link>}
      </div>

      <div className="grid gap-3 lg:grid-cols-[1fr_1fr]">
        <Panel title="Application">
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            {[["Requested link", shortPartnerUrl(a.handle)], ["Country", a.country || "-"], ["Phone", a.phone || "-"], ["WhatsApp", a.whatsapp === "none" ? "Doesn't have it" : a.whatsapp || "-"], ["Telegram", a.telegram === "none" ? "Doesn't have it" : a.telegram || "-"], ["Audience", a.audience || "-"], ["Niche", a.niche || "-"], ["Payout", `${a.payoutMethod === "paypal" ? "PayPal" : a.payoutMethod === "wise" ? "Wise" : "Other"} · ${a.payoutEmail}`], ["Commission", `${a.rate ?? settings.rate}%${a.rate == null ? " (default)" : ""}`]].map(([k, v]) => (
              <div key={k}><dt className="text-xs text-white/45">{k}</dt><dd className="mt-0.5">{v}</dd></div>
            ))}
          </dl>
          <p className="mt-4 text-xs text-white/45">Profiles</p>
          <ul className="mt-1 space-y-1 text-sm">
            {Object.entries(a.socials).map(([k, u]) => (
              <li key={k}><span className="inline-block w-24 capitalize text-white/50">{k === "x" ? "X" : k}</span><a href={u} target="_blank" rel="noreferrer noopener" className="text-[#8fb3ff] hover:underline">{u.replace(/^https?:\/\//, "")}</a></li>
            ))}
          </ul>
          <p className="mt-4 text-xs text-white/45">How they&apos;ll promote Flimzo</p>
          <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-white/80">{a.pitch}</p>
          {a.reviewNote && <p className="mt-4 rounded-[10px] bg-white/[0.04] px-3 py-2 text-xs text-white/60">Note sent: {a.reviewNote}</p>}
        </Panel>
        <ReviewPanel id={a.id} handle={a.handle} status={a.status} rate={a.rate} defaultRate={settings.rate} />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Clicks" value={st.clicks.toLocaleString()} sub={`${st.clicks30} in 30 days`} />
        <Kpi label="Signups" value={st.signups.toLocaleString()} sub={`${(st.conversion * 100).toFixed(1)}% of clicks · ${st.paying} paying`} />
        <Kpi label="Revenue brought" value={money(st.revenueCents)} sub={`Partner earned ${money(st.earnedCents)}`} />
        <Kpi label="Ready to pay" value={money(st.availableCents)} sub={`${money(st.pendingCents)} in refund window · ${money(st.paidCents)} paid`} />
      </div>

      {dev && <DevTools id={a.id} />}

      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title="Clicks, 30 days"><Bars data={days.map((d) => ({ day: d.day, value: d.clicks }))} label="Clicks per day" /></Panel>
        <Panel title="Earnings, 30 days"><Bars data={days.map((d) => ({ day: d.day, value: d.earnedCents }))} format={(n) => money(n).replace(".00", "")} label="Earnings per day" /></Panel>
      </div>

      <Panel title="Payout" action={st.availableCents > 0 ? <PayButton id={a.id} amount={money(st.availableCents)} /> : undefined}>
        {pays.length ? (
          <ul className="divide-y divide-white/[0.06] text-sm">
            {pays.map((p) => (
              <li key={p.id} className="flex justify-between py-2.5"><span className="text-white/60">{new Date(p.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })} · {p.method}{p.reference && ` · ${p.reference}`}{p.paidBy && ` · by ${p.paidBy}`}</span><b className="tabular-nums">{money(p.amountCents)}</b></li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-white/50">No payouts yet. {st.availableCents > 0 ? "Send the money by PayPal or Wise, then mark it paid here." : "Commissions become payable after the refund window."}</p>
        )}
      </Panel>

      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title={`Referred viewers (${refs.length})`}>
          {refs.length ? (
            <ul className="divide-y divide-white/[0.06] text-sm">
              {refs.map((r) => (
                <li key={r.userId} className="flex items-center justify-between gap-3 py-2">
                  <span>{r.name}</span>
                  <span className="flex items-center gap-3 text-xs text-white/45">
                    <span className={cn("rounded-full px-2 py-0.5 font-semibold", r.firstPaidAt ? "bg-good/15 text-good" : r.trialStartedAt ? "bg-accent/20 text-[#8fb3ff]" : "bg-white/[0.06] text-white/60")}>{r.firstPaidAt ? "Paying" : r.trialStartedAt ? "Free month" : "Signed up"}</span>
                    {timeAgo(r.createdAt)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-white/50">No signups yet.</p>
          )}
        </Panel>
        <Panel title="Commissions">
          {coms.length ? (
            <ul className="divide-y divide-white/[0.06] text-sm">
              {coms.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-3 py-2">
                  <span className="text-white/70">{c.productId.startsWith("pass") ? "Pass" : "Coins"} · {money(c.saleCents)} × {c.rate}%<span className="ml-2 text-xs text-white/40">{timeAgo(c.createdAt)}</span></span>
                  <span className="flex items-center gap-3">
                    <span className={cn("text-xs", COM[c.status]?.[1])}>{COM[c.status]?.[0]}</span>
                    <b className="tabular-nums">{money(c.amountCents)}</b>
                    {(c.status === "pending" || c.status === "approved") && <VoidButton id={c.id} />}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-white/50">No commissions yet.</p>
          )}
        </Panel>
      </div>

      <EditPartner id={a.id} v={{ handle: a.handle, displayName: a.displayName, headline: a.headline, avatarUrl: a.avatarUrl ?? "", rate: a.rate, payoutEmail: a.payoutEmail, payoutMethod: a.payoutMethod }} />
    </div>
  );
}
