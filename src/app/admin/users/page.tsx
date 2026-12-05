import { desc, eq, ilike, or, sql } from "drizzle-orm";
import { Search } from "@/components/icons";
import { getDb, schema as s } from "@/lib/db";
import { requireAdmin } from "@/lib/session";
import { grantCoins, setRole, toggleBan } from "@/lib/admin";

export const dynamic = "force-dynamic";

export default async function Users({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const me = await requireAdmin();
  const q = (await searchParams).q?.trim();
  const db = await getDb();
  const rows = await db
    .select({
      id: s.user.id,
      name: s.user.name,
      email: s.user.email,
      role: s.user.role,
      banned: s.user.banned,
      createdAt: s.user.createdAt,
      paid: s.wallet.paidCoins,
      bonus: s.wallet.bonusCoins,
      passUntil: s.wallet.passUntil,
      spent: sql<number>`(select coalesce(sum(amount_cents),0)::int from purchase p where p.user_id = ${s.user.id} and p.status = 'paid')`,
    })
    .from(s.user)
    .leftJoin(s.wallet, eq(s.wallet.userId, s.user.id))
    .where(q ? or(ilike(s.user.name, `%${q}%`), ilike(s.user.email, `%${q}%`)) : undefined)
    .orderBy(desc(s.user.createdAt))
    .limit(100);
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[2rem] font-semibold tracking-[-0.03em]">Users</h1>
          <p className="text-sm text-white/56">{q ? `Results for "${q}"` : "Newest 100 accounts"}</p>
        </div>
        <form className="w-full max-w-sm">
          <label className="flex h-11 items-center gap-2 rounded-[10px] bg-[rgb(139_136_146/0.24)] px-3">
            <Search size={17} className="text-white/56" />
            <input name="q" defaultValue={q} placeholder="Search name or email" className="w-full bg-transparent text-sm outline-none placeholder:text-white/40" />
          </label>
        </form>
      </header>
      <div className="overflow-x-auto rounded-[14px] bg-ink-3">
        <table className="w-full min-w-[960px] text-sm">
          <thead className="text-left text-xs text-white/45">
            <tr>
              <th className="p-4 font-medium">User</th>
              <th className="font-medium">Joined</th>
              <th className="font-medium">Coins</th>
              <th className="font-medium">Pass</th>
              <th className="font-medium">Spent</th>
              <th className="font-medium">Give coins</th>
              <th className="font-medium">Role</th>
              <th className="pr-4 font-medium" />
            </tr>
          </thead>
          <tbody>
            {rows.map((u) => {
              const self = u.id === me.id;
              const pass = u.passUntil && u.passUntil > new Date();
              return (
                <tr key={u.id} className="border-t border-white/5 align-middle">
                  <td className="p-4">
                    <p className="font-medium">{u.name} {u.banned && <span className="ml-1 rounded bg-bad/15 px-1.5 text-[11px] text-bad">Banned</span>}</p>
                    <p className="text-xs text-white/45">{u.email}</p>
                  </td>
                  <td className="text-white/78">{u.createdAt.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</td>
                  <td className="tabular-nums">{((u.paid ?? 0) + (u.bonus ?? 0)).toLocaleString()}</td>
                  <td className="text-white/78">{pass ? `Until ${u.passUntil!.toLocaleDateString("en-US", { month: "short", day: "numeric" })}` : "None"}</td>
                  <td className="tabular-nums">${(Number(u.spent) / 100).toFixed(2)}</td>
                  <td>
                    <form action={grantCoins} className="flex gap-1.5">
                      <input type="hidden" name="userId" value={u.id} />
                      <input name="amount" type="number" placeholder="100" className="input h-8 w-20 px-2 text-sm" />
                      <button className="btn btn-glass h-8 px-3 text-xs">Give</button>
                    </form>
                  </td>
                  <td>
                    <form action={setRole} className="flex gap-1.5">
                      <input type="hidden" name="userId" value={u.id} />
                      <select name="role" defaultValue={u.role ?? "viewer"} disabled={self} className="input h-8 w-28 px-2 py-0 text-sm">
                        <option value="viewer">Viewer</option>
                        <option value="support">Support</option>
                        <option value="admin">Admin</option>
                      </select>
                      {!self && <button className="btn btn-glass h-8 px-3 text-xs">Save</button>}
                    </form>
                  </td>
                  <td className="pr-4 text-right">
                    {!self && (
                      <form action={toggleBan}>
                        <input type="hidden" name="userId" value={u.id} />
                        <button className={u.banned ? "btn btn-glass h-8 px-3 text-xs" : "h-8 px-3 text-xs text-bad hover:underline"}>{u.banned ? "Unban" : "Ban"}</button>
                      </form>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!rows.length && <p className="p-8 text-center text-sm text-white/45">No users found.</p>}
      </div>
    </div>
  );
}
