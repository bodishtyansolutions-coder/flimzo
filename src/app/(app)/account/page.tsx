import Link from "next/link";
import { count, desc, eq } from "drizzle-orm";
import { Crown, Coins, Bookmark, Clock, LifeBuoy, Shield, ChevronRight, Settings, Receipt, Lock } from "@/components/icons";
import { ProfileCard } from "@/components/account/profile";
import { VerifyEmailBanner } from "@/components/auth/forms";
import { requireViewer } from "@/lib/session";
import { getWallet } from "@/lib/wallet";
import { getDb, schema as s } from "@/lib/db";
import { getProduct } from "@/lib/products";
import { getPrefs } from "@/lib/prefs";

export const metadata = { title: "Account" };

export default async function Account({ searchParams }: { searchParams: Promise<{ verified?: string; error?: string }> }) {
  const sp = await searchParams;
  const v = await requireViewer("/account");
  const w = await getWallet(v.id);
  const prefs = await getPrefs(v.id);
  const db = await getDb();
  const [u] = await db.select().from(s.user).where(eq(s.user.id, v.id));
  const [{ n: listN }] = await db.select({ n: count() }).from(s.myList).where(eq(s.myList.userId, v.id));
  const [{ n: epN }] = await db.select({ n: count() }).from(s.progress).where(eq(s.progress.userId, v.id));
  const [last] = await db.select().from(s.purchase).where(eq(s.purchase.userId, v.id)).orderBy(desc(s.purchase.createdAt)).limit(1);
  const stats: [string, string | number, React.ReactNode, string][] = [
    ["Coins", w.total.toLocaleString(), <Coins key="c" size={18} />, "/wallet"],
    ["In My List", Number(listN), <Bookmark key="b" size={18} />, "/library"],
    ["Episodes watched", Number(epN), <Clock key="e" size={18} />, "/library?tab=history"],
  ];
  const links: [string, string, string, React.ReactNode][] = [
    ["/account/settings", "Settings", "Playback, language, notifications, parental controls", <Settings key="s" size={18} />],
    ["/account/billing", "Billing", last ? "Plan, invoices and coin history" : "Plan, payment and coin history", <Receipt key="r" size={18} />],
    ["/account/security", "Security", "Password and signed-in devices", <Lock key="l" size={18} />],
    ["/account/privacy", "Privacy and data", "Download your data, cookies, delete account", <Shield key="p" size={18} />],
    ["/help", "Help center", "Guides, FAQs and talking to us", <LifeBuoy key="h" size={18} />],
  ];
  if (v.role === "admin" || v.role === "support") links.push(["/admin", "Admin panel", "Content, users, revenue and support inbox", <Shield key="a" size={18} />]);
  return (
    <>
      {sp.verified && !sp.error && u.emailVerified && <p className="rounded-[16px] bg-good/10 px-5 py-4 text-sm text-good">Email confirmed. Thanks!</p>}
      {sp.error && <p className="rounded-[16px] bg-bad/10 px-5 py-4 text-sm text-bad">That confirmation link has expired. Send yourself a new one below.</p>}
      {!u.emailVerified && <VerifyEmailBanner email={u.email} />}
      <ProfileCard name={v.name} email={v.email} avatar={prefs.avatar} since={u.createdAt.toLocaleDateString("en-US", { month: "long", year: "numeric" })} />

      <section className="card relative overflow-hidden p-6 sm:p-7">
        <div className="pointer-events-none absolute -right-24 -top-32 size-80 rounded-full bg-[radial-gradient(closest-side,rgba(0,87,255,0.25),transparent)]" />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <span className="grid size-11 place-items-center rounded-full bg-accent/15 text-accent"><Crown size={20} /></span>
            <div>
              <p className="text-[17px] font-semibold">{w.passActive ? `Flimzo Pass · ${getProduct(w.passPlan ?? "")?.name ?? ""}` : "Free plan"}</p>
              <p className="text-sm text-white/50">
                {w.passActive
                  ? `${w.autoRenew ? "Renews" : "Ends"} ${w.passUntil!.toLocaleDateString("en-US", { month: "long", day: "numeric" })}`
                  : "6 free episodes of every series, then coins or the Pass"}
              </p>
            </div>
          </div>
          <Link href={w.passActive ? "/account/billing" : "/pricing"} className={w.passActive ? "btn btn-glass btn-sm" : "btn btn-brand btn-sm"}>
            {w.passActive ? "Manage plan" : "Get Flimzo Pass"}
          </Link>
        </div>
      </section>

      <div className="grid grid-cols-3 gap-3">
        {stats.map(([l, val, icon, href]) => (
          <Link key={l} href={href} className="card card-hover p-4 sm:p-5">
            <span className="text-white/40">{icon}</span>
            <p className="mt-3 text-2xl font-semibold tracking-[-0.03em] sm:text-3xl">{val}</p>
            <p className="mt-0.5 text-xs text-white/50 sm:text-sm">{l}</p>
          </Link>
        ))}
      </div>

      <section className="card divide-y divide-white/[0.06] overflow-hidden">
        {links.map(([href, t, d, icon]) => (
          <Link key={href} href={href} className="flex items-center gap-4 px-6 py-4 transition-colors hover:bg-white/[0.03]">
            <span className="text-white/50">{icon}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-medium">{t}</span>
              <span className="block truncate text-sm text-white/50">{d}</span>
            </span>
            <ChevronRight size={16} className="text-white/30" />
          </Link>
        ))}
      </section>
    </>
  );
}
