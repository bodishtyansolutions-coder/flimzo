import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { and, asc, desc, eq, inArray, ne } from "drizzle-orm";
import { getDb, schema as s } from "@/lib/db";
import { getViewer } from "@/lib/session";
import { taleBySlug, toCards } from "@/lib/tales";
import { PUBLIC_STATUSES, TALE_STATUS } from "@/lib/tales-meta";
import { Avatar } from "@/components/social/avatar";
import { AlertTriangle, ArrowLeft, ArrowRight, Film, MessageCircle, Pencil, Star } from "@/components/icons";
import { StatusPill, TaleCardView } from "@/components/tales/card";
import { ReadProgress, ReadTracker, ReportButton, SaveButton, ShareButton, VoteButton } from "@/components/tales/interact";
import { TaleComments, type TaleCommentRow } from "@/components/tales/comments";
import { Poster } from "@/components/poster";

export const dynamic = "force-dynamic";

async function load(slug: string) {
  if (!/^[a-z0-9-]{3,80}$/.test(slug)) return null;
  const t = await taleBySlug(slug);
  if (!t) return null;
  const v = await getViewer();
  const staff = v?.role === "admin" || v?.role === "support";
  const owner = v?.id === t.userId;
  if (!PUBLIC_STATUSES.includes(t.status) && !owner && !staff) return null;
  return { t, v, staff, owner };
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const x = await load((await params).slug);
  if (!x) return { title: "Story not found" };
  const pub = PUBLIC_STATUSES.includes(x.t.status);
  return { title: x.t.title, description: x.t.hook, robots: pub ? undefined : { index: false }, openGraph: { title: x.t.title, description: x.t.hook, type: "article" } };
}

export default async function StoryPage({ params }: { params: Promise<{ slug: string }> }) {
  const x = await load((await params).slug);
  if (!x) notFound();
  const { t, v, staff, owner } = x;
  const db = await getDb();
  const [card] = await toCards([t]);
  const [[voted], [saved], rawComments, [series], more] = await Promise.all([
    v ? db.select().from(s.taleUpvote).where(and(eq(s.taleUpvote.taleId, t.id), eq(s.taleUpvote.userId, v.id))) : Promise.resolve([]),
    v ? db.select().from(s.taleSave).where(and(eq(s.taleSave.taleId, t.id), eq(s.taleSave.userId, v.id))) : Promise.resolve([]),
    db
      .select({ c: s.taleComment, name: s.user.name, handle: s.profile.handle, avatar: s.prefs.avatar })
      .from(s.taleComment)
      .innerJoin(s.user, eq(s.user.id, s.taleComment.userId))
      .leftJoin(s.profile, eq(s.profile.userId, s.taleComment.userId))
      .leftJoin(s.prefs, eq(s.prefs.userId, s.taleComment.userId))
      .where(and(eq(s.taleComment.taleId, t.id), eq(s.taleComment.hidden, false), eq(s.user.banned, false)))
      .orderBy(asc(s.taleComment.createdAt))
      .limit(500),
    t.seriesId ? db.select().from(s.series).where(and(eq(s.series.id, t.seriesId), eq(s.series.status, "published"))) : Promise.resolve([]),
    t.anonymous
      ? Promise.resolve([])
      : db.select().from(s.tale).where(and(eq(s.tale.userId, t.userId), ne(s.tale.id, t.id), inArray(s.tale.status, PUBLIC_STATUSES))).orderBy(desc(s.tale.publishedAt)).limit(3),
  ]);
  const comments: TaleCommentRow[] = rawComments.map((r) => ({
    id: r.c.id,
    parentId: r.c.parentId,
    body: r.c.body,
    createdAt: r.c.createdAt.toISOString(),
    userId: r.c.userId,
    name: r.c.userId === t.userId && t.anonymous ? "Storyteller" : r.name,
    handle: r.c.userId === t.userId && t.anonymous ? null : r.handle,
    avatar: r.avatar ?? "blue",
    isAuthor: r.c.userId === t.userId,
  }));
  const moreCards = await toCards(more);
  const pub = PUBLIC_STATUSES.includes(t.status);
  const paras = t.body.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const editable = owner && ["draft", "changes", "review", "rejected"].includes(t.status);

  return (
    <div className="px-page pt-6">
      {pub && <ReadProgress target="tale-body" />}
      {pub && <ReadTracker id={t.id} target="tale-body" />}
      <div className="mx-auto max-w-[720px]">
        <Link href="/stories" className="inline-flex items-center gap-1.5 text-sm text-white/50 hover:text-white"><ArrowLeft size={15} /> All stories</Link>

        {!pub && (
          <div className="mt-5 rounded-2xl border border-warn/25 bg-warn/[0.06] p-4 text-sm">
            <p className="flex items-center gap-2 font-semibold text-warn"><AlertTriangle size={16} /> {TALE_STATUS[t.status]?.label ?? t.status}: only {owner ? "you and" : ""} our team can see this.</p>
            {t.reviewNote && <p className="mt-2 whitespace-pre-line text-white/70"><b>Note from our team:</b> {t.reviewNote}</p>}
            {editable && <Link href={`/stories/new?id=${t.id}`} className="btn btn-glass btn-sm mt-3 gap-2"><Pencil size={15} /> Edit story</Link>}
          </div>
        )}

        <header className="mt-8">
          <div className="flex flex-wrap items-center gap-2">
            {card.featured && <span className="inline-flex items-center gap-1 rounded-full bg-warn/12 px-2.5 py-1 text-xs font-medium text-warn"><Star size={12} weight="fill" /> Staff pick</span>}
            {["picked", "production", "released"].includes(t.status) && <StatusPill status={t.status} />}
            {t.themes.map((th) => (
              <Link key={th} href={`/stories?theme=${encodeURIComponent(th)}`} className="rounded-full bg-white/6 px-2.5 py-1 text-xs text-white/60 hover:text-white">{th}</Link>
            ))}
          </div>
          <h1 className="mt-5 text-balance text-[clamp(2rem,5vw,3.4rem)] font-semibold leading-[1.02] tracking-[-0.045em]">{t.title}</h1>
          <p className="mt-4 text-lg leading-relaxed text-white/60">{t.hook}</p>
          <div className="mt-6 flex items-center gap-3 border-y border-white/8 py-4 text-sm">
            <Avatar name={card.author.name} color={card.author.avatar} size={38} />
            <div className="min-w-0">
              {card.author.handle ? <Link href={`/u/${card.author.handle}`} className="font-semibold hover:underline">{card.author.name}</Link> : <p className="font-semibold">{card.author.name}</p>}
              <p className="text-white/45">
                {t.publishedAt ? new Date(t.publishedAt).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }) : "Not published yet"} · {card.minutes} min read
              </p>
            </div>
          </div>
        </header>

        {series && (
          <Link href={`/series/${series.slug}`} className="card card-hover mt-6 flex items-center gap-4 overflow-hidden p-3 pr-5">
            <Poster src={series.poster} title={series.title} accent={series.accent} showTitle={false} className="aspect-[2/3] w-14 shrink-0 rounded-lg" sizes="56px" />
            <div className="min-w-0 flex-1">
              <p className="eyebrow !text-[#8db2ff]">Now a Flimzo series</p>
              <p className="mt-1 truncate font-semibold">{series.title}</p>
            </div>
            <span className="btn btn-brand btn-sm gap-2"><Film size={16} /> Watch</span>
          </Link>
        )}

        {t.warnings.length > 0 && (
          <p className="mt-6 flex items-start gap-2 rounded-xl bg-white/[0.04] px-4 py-3 text-sm text-white/60">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" /> <span>This story mentions: {t.warnings.join(", ").toLowerCase()}.</span>
          </p>
        )}

        <article id="tale-body" className="mt-8 space-y-5 text-[1.075rem] leading-[1.8] text-white/85">
          {paras.map((p, i) => (
            <p key={i} className="whitespace-pre-line">{p}</p>
          ))}
        </article>

        {pub && (
          <div className="mt-10 flex flex-wrap items-center gap-2 border-y border-white/8 py-5">
            <VoteButton id={t.id} votes={card.votes} on={!!voted} own={owner} big />
            <SaveButton id={t.id} on={!!saved} />
            <ShareButton title={t.title} path={`/stories/${t.slug}`} />
            <a href="#comments" className="btn btn-glass btn-sm gap-2"><MessageCircle size={16} /> {comments.length}</a>
            {!owner && <span className="ml-auto"><ReportButton id={t.id} /></span>}
          </div>
        )}

        {pub && (
          <div className="mt-6 rounded-2xl bg-gradient-to-br from-accent/20 via-accent/5 to-transparent p-6">
            <p className="font-semibold">Should this be a series?</p>
            <p className="mt-1 text-sm leading-relaxed text-white/60">Vote for it. Our team reads the most voted stories every week, and the storytellers we pick get paid.</p>
            <Link href="/stories/new" className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-white hover:underline">Got a story of your own? Share it <ArrowRight size={15} /></Link>
          </div>
        )}

        {pub && (
          <div className="mt-12">
            <TaleComments taleId={t.id} comments={comments} me={v?.id ?? null} canModerate={staff || owner} />
          </div>
        )}
      </div>

      {moreCards.length > 0 && (
        <div className="mx-auto mt-20 max-w-[1100px]">
          <h2 className="text-xl font-semibold tracking-tight">More from {card.author.name}</h2>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {moreCards.map((m) => <TaleCardView key={m.id} t={m} />)}
          </div>
        </div>
      )}
    </div>
  );
}
