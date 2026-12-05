import { PageHero } from "@/components/page-hero";
import { Check, Coins, Crown } from "@/components/icons";
import { BuyButton } from "@/components/app/buy-button";
import { Reveal } from "@/components/reveal";
import { PRODUCTS, EPISODE_COINS, FREE_EPISODES } from "@/lib/products";
import { money, cn } from "@/lib/utils";
import Link from "next/link";
import { cookies } from "next/headers";
import { getViewer } from "@/lib/session";
import { AFF_COOKIE, freeMonthOffer, getAffiliateSettings } from "@/lib/affiliate";
import { getDb, schema as s } from "@/lib/db";
import { eq } from "drizzle-orm";

/** The partner's free month, for a signed-in viewer who qualifies or a visitor who arrived through a partner. */
async function partnerOffer() {
  const v = await getViewer();
  if (v) return freeMonthOffer(v.id);
  const id = (await cookies()).get(AFF_COOKIE)?.value;
  if (!id) return null;
  const db = await getDb();
  const [a] = await db.select().from(s.affiliate).where(eq(s.affiliate.id, id));
  if (!a || a.status !== "approved") return null;
  return { days: (await getAffiliateSettings()).trialDays, partner: a.displayName, handle: a.handle };
}

export const metadata = { title: "Pricing", description: "Watch 6 episodes of every series free. Unlock more with coins or go unlimited with Flimzo Pass." };

export default async function Pricing({ searchParams }: { searchParams: Promise<{ back?: string }> }) {
  const back = (await searchParams).back;
  const offer = await partnerOffer();
  const passes = PRODUCTS.filter((p) => p.kind === "pass");
  const packs = PRODUCTS.filter((p) => p.kind === "coins");
  return (
    <div className="px-page mx-auto max-w-6xl">
      <PageHero center eyebrow="Pricing" title={<>Start free. <span className="text-white/40">Go unlimited when you&apos;re hooked.</span></>} sub={`The first ${FREE_EPISODES} episodes of every series are always free. Pay only for what you want to watch next.`} />

      <div className="grid gap-3 lg:grid-cols-3">
        {passes.map((p, i) =>
          p.kind === "pass" ? (
            <Reveal key={p.id} delay={i * 0.08} className={cn("relative flex flex-col rounded-[20px] p-8", p.id === "pass_month" ? "card border-accent/60 bg-[linear-gradient(180deg,rgba(0,87,255,0.14),#070709_55%)] shadow-[0_30px_90px_-40px_rgba(0,87,255,0.8)]" : "card")}>
              {p.badge && <span className="pill absolute -top-3 left-8 bg-[image:var(--brand-gradient)] font-semibold">{p.badge}</span>}
              <p className="flex items-center gap-2 font-semibold"><Crown size={18} className="text-flame" /> Flimzo Pass {p.name}</p>
              {offer && p.id === "pass_month" ? (
                <>
                  <p className="mt-6 text-5xl font-semibold tracking-tight">$0</p>
                  <p className="mt-1 text-sm text-mute">first month, a gift from {offer.partner}. Then {money(p.priceCents)} a month.</p>
                </>
              ) : (
                <>
                  <p className="mt-6 text-5xl font-semibold tracking-tight">{money(p.introCents ?? p.priceCents)}</p>
                  <p className="mt-1 text-sm text-mute">{p.introCents ? `first week, then ${money(p.priceCents)} a week` : `per ${p.interval}`}</p>
                </>
              )}
              <ul className="mt-8 space-y-3 text-sm text-soft">
                {["Every episode of every series", "Full HD playback", "Early access to new drops", "Cancel anytime"].map((f) => (
                  <li key={f} className="flex gap-2"><Check size={16} className="mt-0.5 shrink-0 text-good" /> {f}</li>
                ))}
              </ul>
              <BuyButton productId={p.id} back={back} className={cn("mt-8 h-12 w-full", p.id === "pass_month" ? "btn-brand" : "btn-primary")}>{offer && p.id === "pass_month" ? "Start your free month" : `Get ${p.name}`}</BuyButton>
            </Reveal>
          ) : null,
        )}
      </div>

      <Reveal className="mt-24">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-3xl font-semibold tracking-tight">Or pay as you go with coins</h2>
            <p className="mt-2 text-mute">One episode costs {EPISODE_COINS} coins and stays unlocked forever.</p>
          </div>
          <Link href="/rewards" className="pill h-9 px-4 text-sm hover:bg-white/15">Earn free coins daily</Link>
        </div>
      </Reveal>
      <div className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {packs.map((p, i) =>
          p.kind === "coins" ? (
            <Reveal key={p.id} delay={i * 0.06} className="card relative flex flex-col p-6">
              {p.badge && <span className="pill absolute -top-3 left-5 bg-white text-[10px] font-semibold text-black">{p.badge}</span>}
              <p className="text-sm text-mute">{p.name}</p>
              <p className="mt-3 flex items-center gap-2 text-3xl font-semibold"><Coins size={24} className="text-warn" />{p.coins.toLocaleString()}</p>
              <p className="text-sm font-medium text-good">+{p.bonus.toLocaleString()} bonus coins</p>
              <p className="mt-2 text-xs text-mute">About {Math.floor((p.coins + p.bonus) / EPISODE_COINS)} episodes</p>
              <BuyButton productId={p.id} back={back} className="btn-glass mt-6 w-full">{money(p.priceCents)}</BuyButton>
            </Reveal>
          ) : null,
        )}
      </div>
      <p className="mt-8 text-center text-xs text-mute">Prices in USD. Taxes may apply. Payments are processed securely by Stripe. See our <Link href="/refunds" className="underline">Refund Policy</Link>.</p>
    </div>
  );
}
