import Link from "next/link";
import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { requireStaff } from "@/lib/session";
import { getDb, schema as s } from "@/lib/db";
import { getTaleSettings, listTales, toCards } from "@/lib/tales";
import { PUBLIC_STATUSES, REPORT_REASONS, money } from "@/lib/tales-meta";
import { Kpi, Panel } from "@/components/admin/charts";
import { StatusPill } from "@/components/tales/card";
import { PayButton, ReportActions, TaleSettingsForm } from "@/components/tales/admin";
import { cn, timeAgo } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata = { title: "Story Suite" };

const daysAgo = (n: number) => new Date(Date.now() - n * 86400000);
const reasonLabel = (k: string) => REPORT_REASONS.find(([r]) => r === k)?.[1] ?? k;

export default async function StorySuite({ searchParams }: { searchParams: Promise<{ tab?: string; status?: string; q?: string }> }) {
  const v = await requireStaff();
  const admin = v.role === "admin";
  const sp = await searchParams;
  const TABS: [string, string][] = [["queue", "Review queue"], ["all", "All stories"], ["reports", "Reports"]];
  if (admin) TABS.push(["deals", "Deals and payouts"], ["settings", "Settings"]);
  const tab = TABS.some(([k]) => k === sp.tab) ? sp.tab! : "queue";
  const db = await getDb();
  const weekAgo = daysAgo(7);

  const [[counts], [{ week }], [{ openReports }], [{ readers }], [{ signed }], [{ owed }]] = await Promise.all([
    db.select({ review: sql<number>`count(*) filter (where ${s.tale.status} = 'review')::int`, pub: sql<number>`count(*) filter (where ${s.tale.status} in ('published','picked','production','released'))::int`, hidden: sql<number>`count(*) filter (where ${s.tale.status} = 'hidden')::int`, picked: sql<number>`count(*) filter (where ${s.tale.status} in ('picked','production','released'))::int` }).from(s.tale),
    db.select({ week: sql<number>`count(*)::int` }).from(s.tale).where(and(inArray(s.tale.status, PUBLIC_STATUSES), gte(s.tale.publishedAt, weekAgo))),
    db.select({ openReports: sql<number>`count(*)::int` }).from(s.taleReport).where(eq(s.taleReport.status, "open")),
    db.select({ readers: sql<number>`count(distinct ${s.taleRead.visitor})::int` }).from(s.taleRead).where(gte(s.taleRead.day, weekAgo.toISOString().slice(0, 10))),
    db.select({ signed: sql<number>`count(*)::int` }).from(s.taleDeal).where(eq(s.taleDeal.status, "signed")),
    db.select({ owed: sql<number>`coalesce(sum(${s.taleEarning.amountCents}),0)::int` }).from(s.taleEarning).where(eq(s.taleEarning.status, "pending")),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Share Your Story</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em]">Story Suite</h1>
        </div>
        <Link href="/stories" className="btn btn-glass btn-sm">Open the board</Link>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Waiting for review" value={String(counts.review)} sub={`${openReports} open report${Number(openReports) === 1 ? "" : "s"} · ${counts.hidden} hidden`} />
        <Kpi label="Public stories" value={String(counts.pub)} sub={`${week} new this week`} />
        <Kpi label="Readers, 7 days" value={Number(readers).toLocaleString()} sub="People who opened a story" />
        <Kpi label="Becoming series" value={String(counts.picked)} sub={admin ? `${signed} signed · ${money(Number(owed))} to pay` : `${signed} signed`} />
      </div>

      <nav className="no-scrollbar flex gap-6 overflow-x-auto border-b border-white/8">
        {TABS.map(([k, l]) => (
          <Link key={k} href={`/admin/stories${k === "queue" ? "" : `?tab=${k}`}`} className={cn("-mb-px flex shrink-0 items-center gap-2 border-b-2 pb-3 text-[15px] font-medium", tab === k ? "border-accent text-white" : "border-transparent text-white/56 hover:text-white")}>
            {l}
            {k === "queue" && counts.review > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-accent px-1.5 text-[11px] font-bold">{counts.review}</span>}
            {k === "reports" && Number(openReports) > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-bad px-1.5 text-[11px] font-bold text-black">{openReports}</span>}
          </Link>
        ))}
      </nav>

      {tab === "queue" && <Queue />}
      {tab === "all" && <All status={sp.status} q={sp.q} />}
      {tab === "reports" && <Reports />}
      {tab === "deals" && admin && <Deals />}
      {tab === "settings" && admin && <TaleSettingsForm s={await getTaleSettings()} />}
    </div>
  );
}

async function Queue() {
  const db = await getDb();
  const rows = await db.select({ t: s.tale, name: s.user.name, email: s.user.email }).from(s.tale).innerJoin(s.user, eq(s.user.id, s.tale.userId)).where(eq(s.tale.status, "review")).orderBy(s.tale.updatedAt);
  const top = await listTales({ tab: "trending", limit: 8 });
  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_380px]">
      <Panel title={rows.length ? `${rows.length} waiting, oldest first` : "Nothing waiting"}>
        {rows.length ? (
          <ul className="divide-y divide-white/[0.06]">
            {rows.map(({ t, name }) => (
              <li key={t.id} className="py-3">
                <Link href={`/admin/stories/${t.id}`} className="font-medium hover:underline">{t.title || "Untitled"}</Link>
                <p className="mt-0.5 line-clamp-1 text-sm text-white/50">{t.hook}</p>
                <p className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-white/45">
                  <span>{name}{t.anonymous ? " (anonymous)" : t.penName ? ` as ${t.penName}` : ""}</span>
                  <span>· sent {timeAgo(t.updatedAt)}</span>
                  {t.flags.map((f) => <span key={f} className="rounded-full bg-warn/12 px-2 py-0.5 text-warn">{f}</span>)}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-white/50">All caught up. New stories show up here before they go public.</p>
        )}
      </Panel>
      <Panel title="Trending now" action={<Link href="/stories" className="text-sm text-white/56 hover:text-white">Board</Link>}>
        {top.length ? (
          <ol className="space-y-3 text-sm">
            {top.map((t, i) => (
              <li key={t.id} className="flex gap-3">
                <span className="w-5 shrink-0 font-mono text-white/35">{i + 1}</span>
                <div className="min-w-0">
                  <Link href={`/admin/stories/${t.id}`} className="line-clamp-1 font-medium hover:underline">{t.title}</Link>
                  <p className="text-xs text-white/45 tabular-nums">{t.votes} votes · {t.saves} saves · {t.comments} comments</p>
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-sm text-white/50">No public stories yet.</p>
        )}
      </Panel>
    </div>
  );
}

async function All({ status, q }: { status?: string; q?: string }) {
  const db = await getDb();
  const where = [];
  if (status) where.push(eq(s.tale.status, status));
  if (q) where.push(sql`(${s.tale.title} ilike ${"%" + q.slice(0, 80) + "%"} or ${s.tale.hook} ilike ${"%" + q.slice(0, 80) + "%"})`);
  const rows = await db.select().from(s.tale).where(where.length ? and(...where) : undefined).orderBy(desc(s.tale.updatedAt)).limit(200);
  const cards = await toCards(rows);
  const STAT = ["", "draft", "review", "changes", "published", "picked", "production", "released", "hidden", "rejected"];
  return (
    <Panel title={`${rows.length}${rows.length === 200 ? "+" : ""} stories`}>
      <form className="mb-4 flex flex-wrap gap-2">
        <input type="hidden" name="tab" value="all" />
        <select name="status" defaultValue={status ?? ""} aria-label="Status" className="h-9 rounded-[10px] border border-white/10 bg-white/[0.03] px-3 text-sm">
          {STAT.map((x) => <option key={x} value={x}>{x ? x[0].toUpperCase() + x.slice(1) : "Any status"}</option>)}
        </select>
        <input name="q" defaultValue={q} placeholder="Search title or hook" aria-label="Search" className="h-9 w-64 rounded-[10px] border border-white/10 bg-white/[0.03] px-3 text-sm outline-none" />
        <button className="btn btn-glass btn-sm h-9">Filter</button>
      </form>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="text-left text-xs text-white/45">
            <tr><th className="pb-2 font-normal">Story</th><th className="pb-2 font-normal">Status</th><th className="pb-2 text-right font-normal">Votes</th><th className="pb-2 text-right font-normal">Saves</th><th className="pb-2 text-right font-normal">Comments</th><th className="pb-2 text-right font-normal">Updated</th></tr>
          </thead>
          <tbody className="tabular-nums">
            {cards.map((c, i) => (
              <tr key={c.id} className="border-t border-white/[0.06]">
                <td className="max-w-[360px] py-2.5"><Link href={`/admin/stories/${c.id}`} className="line-clamp-1 font-medium hover:underline">{c.title || "Untitled"}</Link><span className="text-xs text-white/45">{c.author.name}</span></td>
                <td><StatusPill status={c.status} /></td>
                <td className="text-right">{c.votes}</td>
                <td className="text-right">{c.saves}</td>
                <td className="text-right">{c.comments}</td>
                <td className="text-right text-white/50">{timeAgo(rows[i].updatedAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

async function Reports() {
  const db = await getDb();
  const rows = await db
    .select({ r: s.taleReport, title: s.tale.title, status: s.tale.status, comment: s.taleComment.body, by: s.user.name })
    .from(s.taleReport)
    .innerJoin(s.tale, eq(s.tale.id, s.taleReport.taleId))
    .innerJoin(s.user, eq(s.user.id, s.taleReport.userId))
    .leftJoin(s.taleComment, eq(s.taleComment.id, s.taleReport.commentId))
    .where(eq(s.taleReport.status, "open"))
    .orderBy(desc(s.taleReport.createdAt));
  // one row per reported thing
  const groups = new Map<string, typeof rows>();
  for (const x of rows) {
    const k = `${x.r.taleId}:${x.r.commentId ?? ""}`;
    groups.set(k, [...(groups.get(k) ?? []), x]);
  }
  if (!groups.size) return <Panel title="No open reports"><p className="text-sm text-white/50">Reports from readers show up here. Stories or comments reported by several people are hidden automatically until you decide.</p></Panel>;
  return (
    <div className="space-y-3">
      {[...groups.values()].map((g) => {
        const x = g[0];
        return (
          <Panel key={`${x.r.taleId}:${x.r.commentId}`} title={x.r.commentId ? "Comment" : "Story"} action={<span className="text-xs text-white/45">{g.length} report{g.length === 1 ? "" : "s"} · {timeAgo(x.r.createdAt)}</span>}>
            <Link href={`/admin/stories/${x.r.taleId}`} className="font-medium hover:underline">{x.title}</Link> {!x.r.commentId && <StatusPill status={x.status} className="ml-2" />}
            {x.comment && <p className="mt-2 rounded-xl bg-white/[0.04] p-3 text-sm text-white/75">&ldquo;{x.comment}&rdquo;</p>}
            <ul className="mt-3 space-y-1 text-sm text-white/60">
              {g.map(({ r, by }) => <li key={r.id}><b className="text-white/80">{reasonLabel(r.reason)}</b> · {by}{r.note && `: ${r.note}`}</li>)}
            </ul>
            <div className="mt-4"><ReportActions taleId={x.r.taleId} commentId={x.r.commentId ?? undefined} /></div>
          </Panel>
        );
      })}
    </div>
  );
}

async function Deals() {
  const db = await getDb();
  const [deals, owed] = await Promise.all([
    db.select({ d: s.taleDeal, title: s.tale.title, taleId: s.tale.id, name: s.user.name }).from(s.taleDeal).innerJoin(s.tale, eq(s.tale.id, s.taleDeal.taleId)).innerJoin(s.user, eq(s.user.id, s.taleDeal.userId)).orderBy(desc(s.taleDeal.offeredAt)),
    db
      .select({ userId: s.taleEarning.userId, name: s.user.name, email: s.user.email, method: s.profile.payoutMethod, payTo: s.profile.payoutEmail, n: sql<number>`sum(${s.taleEarning.amountCents})::int` })
      .from(s.taleEarning)
      .innerJoin(s.user, eq(s.user.id, s.taleEarning.userId))
      .leftJoin(s.profile, eq(s.profile.userId, s.taleEarning.userId))
      .where(eq(s.taleEarning.status, "pending"))
      .groupBy(s.taleEarning.userId, s.user.name, s.user.email, s.profile.payoutMethod, s.profile.payoutEmail),
  ]);
  return (
    <div className="space-y-4">
      <Panel title="Storytellers to pay">
        {owed.length ? (
          <ul className="divide-y divide-white/[0.06] text-sm">
            {owed.map((o) => (
              <li key={o.userId} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="font-medium">{o.name} <span className="font-normal text-white/45">{o.email}</span></p>
                  <p className="text-xs text-white/45">{o.payTo ? `${o.method === "wise" ? "Wise" : "PayPal"}: ${o.payTo}` : "No payout details yet"}</p>
                </div>
                <PayButton userId={o.userId} amount={Number(o.n)} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-white/50">Nobody is owed anything right now.</p>
        )}
      </Panel>
      <Panel title="All deals">
        {deals.length ? (
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-white/45"><tr><th className="pb-2 font-normal">Story</th><th className="pb-2 font-normal">Storyteller</th><th className="pb-2 font-normal">Terms</th><th className="pb-2 font-normal">Status</th><th className="pb-2 text-right font-normal">Offered</th></tr></thead>
            <tbody>
              {deals.map(({ d, title, taleId, name }) => (
                <tr key={d.id} className="border-t border-white/[0.06]">
                  <td className="py-2.5"><Link href={`/admin/stories/${taleId}`} className="font-medium hover:underline">{title}</Link></td>
                  <td>{name}</td>
                  <td className="text-white/60">{d.sharePct}%{d.optionCents ? ` + ${money(d.optionCents)}` : ""}</td>
                  <td className="capitalize">{d.status}</td>
                  <td className="text-right text-white/50">{timeAgo(d.offeredAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="text-sm text-white/50">No offers yet. Open a story to make one.</p>
        )}
      </Panel>
    </div>
  );
}
