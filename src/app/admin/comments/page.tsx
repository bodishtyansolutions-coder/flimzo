import Link from "next/link";
import { and, desc, eq, gt, or } from "drizzle-orm";
import { getDb, schema as s } from "@/lib/db";
import { requireStaff } from "@/lib/session";
import { moderateComment } from "@/lib/admin";
import { cn, timeAgo } from "@/lib/utils";

export const dynamic = "force-dynamic";

const TABS = [["flagged", "Needs review"], ["all", "All comments"], ["hidden", "Hidden"]] as const;

export default async function Comments({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  await requireStaff();
  const tab = (await searchParams).tab ?? "flagged";
  const db = await getDb();
  const where = tab === "hidden" ? eq(s.comment.hidden, true) : tab === "flagged" ? or(gt(s.comment.reports, 0), and(eq(s.comment.hidden, true), gt(s.comment.reports, 0))) : undefined;
  const rows = await db
    .select({
      id: s.comment.id,
      body: s.comment.body,
      hidden: s.comment.hidden,
      reports: s.comment.reports,
      parentId: s.comment.parentId,
      createdAt: s.comment.createdAt,
      name: s.user.name,
      email: s.user.email,
      number: s.episode.number,
      slug: s.series.slug,
      title: s.series.title,
    })
    .from(s.comment)
    .innerJoin(s.user, eq(s.user.id, s.comment.userId))
    .innerJoin(s.episode, eq(s.episode.id, s.comment.episodeId))
    .innerJoin(s.series, eq(s.series.id, s.episode.seriesId))
    .where(where)
    .orderBy(desc(s.comment.reports), desc(s.comment.createdAt))
    .limit(200);
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-[2rem] font-semibold tracking-[-0.03em]">Comments</h1>
        <p className="text-sm text-white/56">Comments reported by 3 people are hidden automatically until someone reviews them.</p>
      </header>
      <div className="flex gap-2">
        {TABS.map(([k, l]) => (
          <Link key={k} href={`/admin/comments?tab=${k}`} className={cn("rounded-full px-4 py-1.5 text-sm font-medium", tab === k ? "bg-white text-black" : "bg-white/[0.06] text-white/70 hover:text-white")}>{l}</Link>
        ))}
      </div>
      <div className="card divide-y divide-white/[0.06] overflow-hidden">
        {rows.length === 0 && <p className="p-8 text-center text-sm text-white/56">Nothing here. The community is behaving.</p>}
        {rows.map((c) => (
          <div key={c.id} className="flex flex-wrap items-start justify-between gap-4 p-5">
            <div className="min-w-0 max-w-2xl">
              <p className="text-xs text-white/50">
                <span className="font-semibold text-white/90">{c.name}</span> · {c.email} · {timeAgo(c.createdAt)} ·{" "}
                <Link href={`/watch/${c.slug}/${c.number}?comments=1`} className="underline">{c.title} ep {c.number}</Link>
                {c.parentId && " · reply"}
              </p>
              <p className={cn("mt-1.5 text-[15px]", c.hidden && "text-white/50 line-through")}>{c.body}</p>
              <div className="mt-2 flex gap-2 text-xs">
                {c.reports > 0 && <span className="rounded bg-[#e5484d]/15 px-1.5 py-0.5 font-semibold text-[#ff8b8e]">{c.reports} reports</span>}
                {c.hidden && <span className="rounded bg-white/10 px-1.5 py-0.5 font-semibold text-white/70">Hidden</span>}
              </div>
            </div>
            <div className="flex gap-2">
              {[c.hidden || c.reports > 0 ? ["restore", "Approve"] : null, !c.hidden ? ["hide", "Hide"] : null, ["delete", "Delete"]].filter(Boolean).map((x) => {
                const [op, label] = x as string[];
                return (
                  <form key={op} action={moderateComment}>
                    <input type="hidden" name="id" value={c.id} />
                    <input type="hidden" name="op" value={op} />
                    <button className={cn("btn btn-sm", op === "delete" ? "bg-white/[0.06] text-[#ff8b8e] hover:bg-white/10" : op === "restore" ? "btn-brand" : "btn-glass")}>{label}</button>
                  </form>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
