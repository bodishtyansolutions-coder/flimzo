import Link from "next/link";
import { desc } from "drizzle-orm";
import { requireAdmin } from "@/lib/session";
import { getDb, schema as s } from "@/lib/db";
import { affiliateStats } from "@/lib/affiliate";
import { AffNav } from "@/components/affiliates/nav";
import { AFF_STATUS } from "@/lib/affiliate-meta";
import { Search } from "@/components/icons";
import { cn, money, timeAgo } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata = { title: "Partners · Affiliate Suite" };

export default async function Applications({ searchParams }: { searchParams: Promise<{ status?: string; q?: string }> }) {
  await requireAdmin();
  const { status = "pending", q = "" } = await searchParams;
  const db = await getDb();
  const all = await db.select().from(s.affiliate).orderBy(desc(s.affiliate.createdAt));
  const counts = Object.fromEntries(Object.keys(AFF_STATUS).map((k) => [k, all.filter((a) => a.status === k).length]));
  const ql = q.toLowerCase();
  const list = all.filter((a) => (status === "all" || a.status === status) && (!q || [a.displayName, a.handle, a.email, a.niche].some((x) => x.toLowerCase().includes(ql))));
  const stats = await affiliateStats(list.map((a) => a.id));
  const qs = (o: Record<string, string>) => "?" + new URLSearchParams({ status, q, ...o }).toString();

  return (
    <div className="space-y-6">
      <AffNav active="applications" pending={counts.pending} />
      <div className="flex flex-wrap items-center gap-2">
        {[["pending", `Pending ${counts.pending}`], ["approved", `Active ${counts.approved}`], ["paused", `Paused ${counts.paused}`], ["rejected", `Rejected ${counts.rejected}`], ["all", `All ${all.length}`]].map(([k, l]) => (
          <Link key={k} href={qs({ status: k })} className={cn("rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors", status === k ? "bg-white text-black" : "bg-white/[0.06] text-white/70 hover:text-white")}>{l}</Link>
        ))}
        <form className="ml-auto">
          <input type="hidden" name="status" value={status} />
          <label className="flex h-10 items-center gap-2 rounded-[10px] border border-white/10 bg-white/[0.03] px-3">
            <Search size={16} className="text-white/50" />
            <input name="q" defaultValue={q} placeholder="Name, link, email" className="w-48 bg-transparent text-sm outline-none" />
          </label>
        </form>
      </div>

      {list.length ? (
        <div className="overflow-x-auto rounded-[14px] bg-ink-3">
          <table className="w-full min-w-[860px] text-sm">
            <thead className="text-left text-xs text-white/45">
              <tr><th className="px-5 py-3 font-normal">Partner</th><th className="py-3 font-normal">Status</th><th className="py-3 font-normal">Audience</th><th className="py-3 font-normal">Profiles</th><th className="py-3 text-right font-normal">Signups</th><th className="py-3 text-right font-normal">Revenue</th><th className="px-5 py-3 text-right font-normal">Applied</th></tr>
            </thead>
            <tbody>
              {list.map((a) => {
                const st = stats.get(a.id)!;
                const [label, cls] = AFF_STATUS[a.status] ?? [a.status, ""];
                return (
                  <tr key={a.id} className="border-t border-white/[0.06] align-top">
                    <td className="px-5 py-3">
                      <Link href={`/admin/affiliates/${a.id}`} className="font-medium hover:underline">{a.displayName}</Link>
                      <p className="text-xs text-white/45">flimza.com/{a.handle} · {a.email}</p>
                    </td>
                    <td className="py-3"><span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", cls)}>{label}</span></td>
                    <td className="py-3 text-white/70">{a.audience || "-"}<p className="text-xs text-white/40">{a.niche}</p></td>
                    <td className="py-3">
                      <div className="flex flex-wrap gap-1">
                        {Object.entries(a.socials).map(([k, u]) => (
                          <a key={k} href={u} target="_blank" rel="noreferrer noopener" className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[11px] capitalize text-white/70 hover:text-white">{k === "x" ? "X" : k}</a>
                        ))}
                      </div>
                    </td>
                    <td className="py-3 text-right tabular-nums">{st.signups}</td>
                    <td className="py-3 text-right tabular-nums">{money(st.revenueCents)}</td>
                    <td className="px-5 py-3 text-right text-white/45">{timeAgo(a.createdAt)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="rounded-[14px] bg-ink-3 px-5 py-10 text-center text-sm text-white/50">Nothing here yet.</p>
      )}
    </div>
  );
}
