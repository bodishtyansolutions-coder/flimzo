import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, desc, eq, gte, sql } from "drizzle-orm";
import { requireStaff } from "@/lib/session";
import { getDb, schema as s } from "@/lib/db";
import { getTaleSettings, isTrusted, toCards } from "@/lib/tales";
import { money } from "@/lib/tales-meta";
import { Kpi, Panel } from "@/components/admin/charts";
import { StatusPill } from "@/components/tales/card";
import { OfferForm, ReviewPanel, RevenueForm, SeriesLink, VisibilityButtons, WithdrawDeal } from "@/components/tales/admin";
import { ArrowLeft, ExternalLink } from "@/components/icons";
import { timeAgo } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata = { title: "Story" };

const since30 = () => new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);

export default async function AdminStory({ params }: { params: Promise<{ id: string }> }) {
  const v = await requireStaff();
  const admin = v.role === "admin";
  const { id } = await params;
  const db = await getDb();
  const [row] = await db.select({ t: s.tale, name: s.user.name, email: s.user.email, joined: s.user.createdAt }).from(s.tale).innerJoin(s.user, eq(s.user.id, s.tale.userId)).where(eq(s.tale.id, id));
  if (!row) notFound();
  const { t } = row;
  const [card] = await toCards([t]);
  const since = since30();
  const [[reads], deals, earnings, seriesOpts, settings, trusted, reports, [prof]] = await Promise.all([
    db.select({ readers: sql<number>`count(distinct ${s.taleRead.visitor})::int`, full: sql<number>`count(distinct ${s.taleRead.visitor}) filter (where ${s.taleRead.depth} >= 90)::int` }).from(s.taleRead).where(and(eq(s.taleRead.taleId, id), gte(s.taleRead.day, since))),
    db.select().from(s.taleDeal).where(eq(s.taleDeal.taleId, id)).orderBy(desc(s.taleDeal.offeredAt)),
    db.select({ e: s.taleEarning }).from(s.taleEarning).innerJoin(s.taleDeal, eq(s.taleDeal.id, s.taleEarning.dealId)).where(eq(s.taleDeal.taleId, id)).orderBy(desc(s.taleEarning.createdAt)),
    admin ? db.select({ id: s.series.id, title: s.series.title }).from(s.series).orderBy(asc(s.series.title)) : Promise.resolve([]),
    getTaleSettings(),
    isTrusted(t.userId),
    db.select({ n: sql<number>`count(*)::int`, reason: s.taleReport.reason }).from(s.taleReport).where(and(eq(s.taleReport.taleId, id), eq(s.taleReport.status, "open"))).groupBy(s.taleReport.reason),
    db.select({ handle: s.profile.handle }).from(s.profile).where(eq(s.profile.userId, t.userId)),
  ]);
  const live = deals.find((d) => d.status === "offered" || d.status === "signed");
  const signed = deals.find((d) => d.status === "signed");
  const pub = ["published", "picked", "production", "released"].includes(t.status);

  return (
    <div className="space-y-6">
      <Link href="/admin/stories" className="inline-flex items-center gap-1.5 text-sm text-white/50 hover:text-white"><ArrowLeft size={15} /> Story Suite</Link>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2"><StatusPill status={t.status} />{t.featured && <span className="text-xs text-warn">Staff pick</span>}</div>
          <h1 className="mt-3 text-3xl font-semibold tracking-[-0.03em]">{t.title || "Untitled"}</h1>
          <p className="mt-1 text-sm text-white/50">
            {row.name} · {row.email}
            {prof && <> · <Link href={`/u/${prof.handle}`} className="hover:text-white">@{prof.handle}</Link></>}
            {" · "}joined {timeAgo(row.joined)}{trusted && " · trusted writer"}
          </p>
          <p className="mt-1 text-xs text-white/40">Shown as {t.anonymous ? "Anonymous" : t.penName || row.name} · agreement {t.agreementVersion ?? "not accepted yet"}{t.agreedAt && ` on ${t.agreedAt.toLocaleDateString("en-US")}`}</p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <Link href={`/stories/${t.slug}`} target="_blank" className="btn btn-glass btn-sm gap-2">Open <ExternalLink size={14} /></Link>
          <VisibilityButtons id={t.id} status={t.status} featured={t.featured} />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Votes" value={String(card.votes)} sub={`${card.saves} saves`} />
        <Kpi label="Comments" value={String(card.comments)} />
        <Kpi label="Readers, 30 days" value={String(reads.readers)} sub={`${reads.full} read to the end`} />
        <Kpi label="Open reports" value={String(reports.reduce((a, r) => a + Number(r.n), 0))} sub={reports.map((r) => r.reason).join(", ") || "None"} />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_420px]">
        <Panel title="The story">
          {t.flags.length > 0 && (
            <div className="mb-4 flex flex-wrap gap-1.5">{t.flags.map((f) => <span key={f} className="rounded-full bg-warn/12 px-2.5 py-1 text-xs text-warn">{f}</span>)}</div>
          )}
          <p className="text-[15px] font-medium text-white/80">{t.hook}</p>
          <p className="mt-2 text-xs text-white/45">Themes: {t.themes.join(", ") || "none"} · Content notes: {t.warnings.join(", ") || "none"} · {card.minutes} min</p>
          <div className="mt-5 max-h-[640px] space-y-4 overflow-y-auto border-t border-white/8 pt-5 text-[15px] leading-relaxed text-white/80">
            {t.body.split(/\n\s*\n/).filter((p) => p.trim()).map((p, i) => <p key={i} className="whitespace-pre-line">{p}</p>)}
          </div>
        </Panel>

        <div className="space-y-4">
          {["review", "changes", "rejected", "published", "hidden"].includes(t.status) && <ReviewPanel id={t.id} status={t.status} note={t.reviewNote} />}

          {admin && pub && !live && <OfferForm taleId={t.id} defaults={settings} />}

          {admin && deals.length > 0 && (
            <Panel title="Deal">
              <ul className="space-y-3 text-sm">
                {deals.map((d) => (
                  <li key={d.id} className="rounded-xl bg-white/[0.04] p-4">
                    <p className="font-medium capitalize">{d.status} · {d.sharePct}%{d.optionCents ? ` + ${money(d.optionCents)}` : ""}</p>
                    <p className="mt-1 text-xs text-white/50">
                      Offered {timeAgo(d.offeredAt)} · {d.optionMonths} months exclusive · rights back after {d.reversionMonths} months
                      {d.status === "offered" && ` · reply by ${d.respondBy.toLocaleDateString("en-US")}`}
                      {d.signedAt && ` · signed by ${d.signedName} ${timeAgo(d.signedAt)}`}
                    </p>
                    {d.status === "offered" && <div className="mt-2"><WithdrawDeal dealId={d.id} /></div>}
                  </li>
                ))}
              </ul>
            </Panel>
          )}

          {admin && signed && (
            <Panel title="Series">
              <SeriesLink taleId={t.id} current={t.seriesId} options={seriesOpts} />
              <p className="mt-2 text-xs text-white/45">Linking a published series marks the story &quot;Now a series&quot; and tells everyone who voted.</p>
            </Panel>
          )}

          {admin && signed && (
            <Panel title="Revenue share">
              <RevenueForm dealId={signed.id} sharePct={signed.sharePct} />
              {earnings.length > 0 && (
                <table className="mt-5 w-full text-sm">
                  <tbody className="tabular-nums">
                    {earnings.map(({ e }) => (
                      <tr key={e.id} className="border-t border-white/[0.06]">
                        <td className="py-2">{e.kind === "option" ? "Signing fee" : e.period}</td>
                        <td className="text-white/45">{e.revenueCents ? `of ${money(e.revenueCents)}` : ""}</td>
                        <td className="text-right">{money(e.amountCents)}</td>
                        <td className="text-right text-white/50">{e.status === "paid" ? `Paid${e.reference ? ` · ${e.reference}` : ""}` : "To pay"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}
