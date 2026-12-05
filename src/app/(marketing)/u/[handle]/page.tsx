import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { getDb, schema as s } from "@/lib/db";
import { getViewer } from "@/lib/session";
import { ensureProfile, profileByHandle, taleEarnings, toCards } from "@/lib/tales";
import { PUBLIC_STATUSES, money } from "@/lib/tales-meta";
import { Avatar } from "@/components/social/avatar";
import { Calendar, ChevronUp, Pencil, Settings } from "@/components/icons";
import { StatusPill, TaleGrid } from "@/components/tales/card";
import { CopyLink } from "@/components/tales/interact";
import { DealCard, DeleteTaleButton, EditTaleLink, PayoutForm, ProfileForm, type DealView } from "@/components/tales/profile";
import { cn, timeAgo } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ handle: string }> }): Promise<Metadata> {
  const h = (await params).handle;
  if (h === "me") return { title: "Your profile", robots: { index: false } };
  const p = await profileByHandle(h);
  return p ? { title: `${p.name} (@${p.p.handle})`, description: p.p.bio || `Stories shared by ${p.name} on Flimza.` } : { title: "Profile not found" };
}

export default async function ProfilePage({ params, searchParams }: { params: Promise<{ handle: string }>; searchParams: Promise<{ tab?: string }> }) {
  const handle = (await params).handle.toLowerCase();
  const tabQ = (await searchParams).tab;
  const v = await getViewer();
  if (handle === "me") {
    if (!v) redirect("/login?next=/u/me");
    const p = await ensureProfile(v.id);
    redirect(`/u/${p.handle}${tabQ ? `?tab=${encodeURIComponent(tabQ)}` : ""}`);
  }
  if (!/^[a-z0-9_]{3,20}$/.test(handle)) notFound();
  const prof = await profileByHandle(handle);
  if (!prof) notFound();
  const me = v?.id === prof.p.userId;
  const db = await getDb();

  const tabs: [string, string][] = [["stories", "Stories"]];
  if (me) tabs.push(["drafts", "Drafts and review"], ["deals", "Deals"], ["earnings", "Earnings"], ["edit", "Edit profile"]);
  const tab = tabs.some(([k]) => k === tabQ) ? tabQ! : "stories";

  // the public never sees anonymous stories on a profile; the owner sees them, marked
  const pubRows = await db
    .select()
    .from(s.tale)
    .where(and(eq(s.tale.userId, prof.p.userId), inArray(s.tale.status, PUBLIC_STATUSES), me ? undefined : eq(s.tale.anonymous, false)))
    .orderBy(desc(s.tale.publishedAt));
  const cards = await toCards(pubRows);
  const votes = cards.reduce((a, c) => a + c.votes, 0);
  const [{ openDeals }] = me ? await db.select({ openDeals: sql<number>`count(*)::int` }).from(s.taleDeal).where(and(eq(s.taleDeal.userId, prof.p.userId), eq(s.taleDeal.status, "offered"))) : [{ openDeals: 0 }];

  return (
    <div className="px-page mx-auto max-w-[1200px] pt-10">
      <header className="flex flex-col gap-6 sm:flex-row sm:items-end">
        {prof.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={prof.image} alt="" className="size-24 rounded-full object-cover" />
        ) : (
          <Avatar name={prof.name} color={prof.avatar} size={96} />
        )}
        <div className="min-w-0 flex-1">
          <h1 className="text-[clamp(1.8rem,4vw,2.6rem)] font-semibold leading-none tracking-[-0.04em]">{prof.name}</h1>
          <p className="mt-2 text-white/50">@{prof.p.handle}</p>
          {prof.p.bio && <p className="mt-3 max-w-xl whitespace-pre-line text-[15px] leading-relaxed text-white/70">{prof.p.bio}</p>}
          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-sm text-white/50">
            <span><b className="text-white">{cards.length}</b> {cards.length === 1 ? "story" : "stories"}</span>
            <span className="flex items-center gap-1"><ChevronUp size={15} /> <b className="text-white">{votes}</b> votes</span>
            <span className="flex items-center gap-1"><Calendar size={14} /> Joined {new Date(prof.createdAt).toLocaleDateString("en-US", { month: "long", year: "numeric" })}</span>
          </div>
        </div>
        <div className="flex gap-2">
          {me ? (
            <>
              <Link href="/stories/new" className="btn btn-brand btn-sm gap-2"><Pencil size={15} /> New story</Link>
              <Link href="/account/settings" className="btn btn-glass btn-sm btn-icon" aria-label="Account settings"><Settings size={17} /></Link>
            </>
          ) : (
            <CopyLink path={`/u/${prof.p.handle}`} label="Share profile" />
          )}
        </div>
      </header>

      {tabs.length > 1 && (
        <nav className="no-scrollbar mt-10 flex gap-6 overflow-x-auto border-b border-white/8">
          {tabs.map(([k, l]) => (
            <Link key={k} href={`/u/${prof.p.handle}${k === "stories" ? "" : `?tab=${k}`}`} className={cn("-mb-px flex shrink-0 items-center gap-2 border-b-2 pb-3 text-[15px] font-medium transition-colors", tab === k ? "border-accent text-white" : "border-transparent text-white/56 hover:text-white")}>
              {l}
              {k === "deals" && Number(openDeals) > 0 && <span className="grid size-5 place-items-center rounded-full bg-accent text-[11px] font-bold">{openDeals}</span>}
            </Link>
          ))}
        </nav>
      )}

      <div className="mt-8">
        {tab === "stories" &&
          (cards.length ? (
            <TaleGrid tales={cards.map((c) => (pubRows.find((r) => r.id === c.id)?.anonymous ? { ...c, author: { ...c.author, name: `${c.author.name} · shared anonymously` } } : c))} />
          ) : (
            <div className="card p-12 text-center">
              <p className="font-semibold">{me ? "You haven't shared a story yet" : "No stories yet"}</p>
              {me && <Link href="/stories/new" className="btn btn-brand btn-sm mt-5">Share your first story</Link>}
            </div>
          ))}
        {me && tab === "drafts" && <Drafts userId={prof.p.userId} />}
        {me && tab === "deals" && <Deals userId={prof.p.userId} />}
        {me && tab === "earnings" && <Earnings userId={prof.p.userId} method={prof.p.payoutMethod} email={prof.p.payoutEmail} />}
        {me && tab === "edit" && <ProfileForm handle={prof.p.handle} bio={prof.p.bio} />}
      </div>
    </div>
  );
}

async function Drafts({ userId }: { userId: string }) {
  const db = await getDb();
  const rows = await db.select().from(s.tale).where(and(eq(s.tale.userId, userId), inArray(s.tale.status, ["draft", "review", "changes", "rejected", "hidden"]))).orderBy(desc(s.tale.updatedAt));
  if (!rows.length) return <p className="text-sm text-white/50">Nothing here. Drafts and stories waiting for review show up here.</p>;
  return (
    <ul className="divide-y divide-white/8 rounded-[20px] border border-white/8">
      {rows.map((t) => (
        <li key={t.id} className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2"><StatusPill status={t.status} /><span className="text-xs text-white/40">Updated {timeAgo(t.updatedAt)}</span></div>
            <Link href={t.status === "draft" ? `/stories/new?id=${t.id}` : `/stories/${t.slug}`} className="mt-2 block truncate font-semibold hover:underline">{t.title || "Untitled story"}</Link>
            {t.reviewNote && ["changes", "rejected", "hidden"].includes(t.status) && <p className="mt-1 text-sm text-white/55"><b className="text-white/75">Our note:</b> {t.reviewNote}</p>}
            {t.status === "hidden" && !t.reviewNote && <p className="mt-1 text-sm text-white/55">Hidden while our team checks reports about it.</p>}
          </div>
          <div className="flex items-center gap-4">
            {["draft", "changes", "review", "rejected"].includes(t.status) && <EditTaleLink id={t.id} />}
            <DeleteTaleButton id={t.id} />
          </div>
        </li>
      ))}
    </ul>
  );
}

async function Deals({ userId }: { userId: string }) {
  const db = await getDb();
  const rows = await db.select({ d: s.taleDeal, title: s.tale.title, slug: s.tale.slug }).from(s.taleDeal).innerJoin(s.tale, eq(s.tale.id, s.taleDeal.taleId)).where(eq(s.taleDeal.userId, userId)).orderBy(desc(s.taleDeal.offeredAt));
  if (!rows.length)
    return (
      <div className="card p-10 text-center">
        <p className="font-semibold">No offers yet</p>
        <p className="mx-auto mt-2 max-w-md text-sm text-white/50">When Flimza wants to make one of your stories into a series, the offer shows up here and we email you. The more votes and reads a story gets, the more likely we notice it.</p>
      </div>
    );
  const deals: DealView[] = rows.map(({ d, title, slug }) => ({ id: d.id, status: d.status, optionCents: d.optionCents, sharePct: d.sharePct, optionMonths: d.optionMonths, reversionMonths: d.reversionMonths, note: d.note, respondBy: d.respondBy.toISOString(), signedName: d.signedName, signedAt: d.signedAt?.toISOString() ?? null, tale: { title, slug } }));
  return (
    <div className="grid max-w-3xl gap-4">
      {deals.map((d) => <DealCard key={d.id} d={d} legalHint="Payment is only owed under a signed agreement." />)}
    </div>
  );
}

async function Earnings({ userId, method, email }: { userId: string; method: string; email: string }) {
  const e = await taleEarnings(userId);
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          {[["Earned", e.total], ["On the way", e.pending], ["Paid", e.paid]].map(([l, n]) => (
            <div key={l as string} className="card p-5"><p className="text-sm text-white/50">{l as string}</p><p className="mt-1 text-2xl font-semibold tabular-nums">{money(n as number)}</p></div>
          ))}
        </div>
        <div className="card p-6">
          <p className="font-semibold">History</p>
          {e.rows.length ? (
            <table className="mt-4 w-full text-sm">
              <tbody className="tabular-nums">
                {e.rows.map((r) => (
                  <tr key={r.id} className="border-t border-white/[0.06]">
                    <td className="py-2.5">{r.kind === "option" ? "Signing fee" : `Revenue share · ${new Date(`${r.period}-01T00:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" })}`}</td>
                    <td className="text-white/45">{r.status === "paid" ? `Paid ${r.paidAt ? timeAgo(r.paidAt) : ""}` : "On the way"}</td>
                    <td className="text-right font-medium">{money(r.amountCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="mt-2 text-sm text-white/50">Once a story of yours becomes a series, your monthly share shows up here.</p>
          )}
        </div>
      </div>
      <PayoutForm method={method} email={email} />
    </div>
  );
}
