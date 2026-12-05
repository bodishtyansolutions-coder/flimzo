import { PageHero } from "@/components/page-hero";
import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { Coins, Crown, ArrowDownLeft, ArrowUpRight } from "@/components/icons";
import { BuyButton } from "@/components/app/buy-button";
import { requireViewer } from "@/lib/session";
import { getWallet } from "@/lib/wallet";
import { getDb, schema as s } from "@/lib/db";
import { PRODUCTS, EPISODE_COINS } from "@/lib/products";
import { money, timeAgo, cn } from "@/lib/utils";

export const metadata = { title: "Wallet" };

export default async function WalletPage({ searchParams }: { searchParams: Promise<{ need?: string; back?: string; paid?: string }> }) {
  const sp = await searchParams;
  const v = await requireViewer("/wallet");
  const w = await getWallet(v.id);
  const db = await getDb();
  const tx = await db.select().from(s.coinTx).where(eq(s.coinTx.userId, v.id)).orderBy(desc(s.coinTx.id)).limit(40);
  const packs = PRODUCTS.filter((p) => p.kind === "coins");
  return (
    <div className="mx-auto max-w-5xl">
      <PageHero eyebrow="Wallet" title={<>Coins &amp; <span className="text-white/40">Flimzo Pass.</span></>} sub="Your balance, top-ups and every coin in and out." className="pt-6 sm:pt-10" />
      {sp.paid && <p className="mb-4 rounded-[12px] bg-good/10 px-4 py-3 text-sm text-good">Payment complete. Your coins are in your wallet.</p>}
      {sp.need && <p className="mb-4 rounded-[12px] bg-warn/10 px-4 py-3 text-sm text-warn">You need {sp.need} more coins to unlock that episode.</p>}

      <div className="grid gap-3 md:grid-cols-[1.3fr_1fr]">
        <div className="card relative overflow-hidden rounded-[20px] p-7">
          <div className="pointer-events-none absolute -right-16 -top-16 size-64 rounded-full bg-[radial-gradient(closest-side,rgba(0,87,255,0.3),transparent)]" />
          <p className="text-sm text-mute">Balance</p>
          <p className="mt-2 flex items-center gap-3 text-6xl font-semibold tracking-tight tabular-nums"><Coins size={42} className="text-warn" />{w.total.toLocaleString()}</p>
          <div className="mt-6 flex gap-6 text-sm">
            <div><p className="text-mute">Purchased</p><p className="font-semibold">{w.paid.toLocaleString()}</p></div>
            <div><p className="text-mute">Bonus</p><p className="font-semibold">{w.bonus.toLocaleString()}</p></div>
            <div><p className="text-mute">Episodes it unlocks</p><p className="font-semibold">{Math.floor(w.total / EPISODE_COINS)}</p></div>
          </div>
          <p className="mt-5 text-xs text-mute">Bonus coins are spent first.</p>
        </div>
        <div className="card flex flex-col p-7">
          <Crown className="text-accent" />
          {w.passActive ? (
            <>
              <p className="mt-4 text-lg font-semibold">Flimzo Pass is active</p>
              <p className="mt-1 text-sm text-mute">Every episode is unlocked until {w.passUntil!.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}.</p>
              <Link href="/account" className="btn btn-glass btn-sm mt-auto self-start">Manage</Link>
            </>
          ) : (
            <>
              <p className="mt-4 text-lg font-semibold">Skip the coins</p>
              <p className="mt-1 text-sm text-mute">Flimzo Pass unlocks every episode of every series.</p>
              <Link href={`/pricing${sp.back ? `?back=${encodeURIComponent(sp.back)}` : ""}`} className="btn btn-brand btn-sm mt-auto self-start">See Flimzo Pass</Link>
            </>
          )}
        </div>
      </div>

      <h2 className="mt-12 px-1 text-xl font-semibold tracking-tight">Get coins</h2>
      <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        {packs.map((p) =>
          p.kind === "coins" ? (
            <div key={p.id} className={cn("card relative flex flex-col p-5", p.badge && "border-white/20 bg-white/6")}>
              {p.badge && <span className="pill absolute -top-3 left-4 bg-[image:var(--brand-gradient)] text-[10px] font-semibold">{p.badge}</span>}
              <p className="text-sm text-mute">{p.name}</p>
              <p className="mt-2 flex items-center gap-1.5 text-2xl font-semibold"><Coins size={20} className="text-warn" />{p.coins.toLocaleString()}</p>
              <p className="text-xs font-medium text-good">+{p.bonus.toLocaleString()} bonus</p>
              <BuyButton productId={p.id} back={sp.back} className="btn-primary btn-sm mt-5 w-full">{money(p.priceCents)}</BuyButton>
            </div>
          ) : null,
        )}
      </div>

      <h2 className="mt-12 px-1 text-xl font-semibold tracking-tight">History</h2>
      <div className="card mt-4 divide-y divide-white/5">
        {tx.length === 0 && <p className="p-6 text-sm text-mute">No activity yet.</p>}
        {tx.map((t) => (
          <div key={t.id} className="flex items-center gap-4 p-4">
            <span className={cn("grid size-9 place-items-center rounded-full", t.amount > 0 ? "bg-good/15 text-good" : "bg-white/8 text-soft")}>
              {t.amount > 0 ? <ArrowDownLeft size={16} /> : <ArrowUpRight size={16} />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{t.note || t.kind}</p>
              <p className="text-xs capitalize text-mute">{t.kind} · {t.bucket} · {timeAgo(t.createdAt)}</p>
            </div>
            <p className={cn("font-semibold tabular-nums", t.amount > 0 ? "text-good" : "")}>{t.amount > 0 ? "+" : ""}{t.amount}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
