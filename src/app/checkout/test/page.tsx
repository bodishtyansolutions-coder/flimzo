import { redirect } from "next/navigation";
import Link from "next/link";
import { ShieldCheck } from "@/components/icons";
import { Logo } from "@/components/logo";
import { getProduct } from "@/lib/products";
import { requireViewer } from "@/lib/session";
import { fulfill, startReferralTrial } from "@/lib/wallet";
import { freeMonthOffer } from "@/lib/affiliate";
import { stripe } from "@/lib/stripe";
import { money, safePath, uid } from "@/lib/utils";

const daysFromNow = (n: number) => new Date(Date.now() + n * 86400000);

// the free test checkout only exists while Stripe isn't set up, and never on a live site unless ALLOW_TEST_CHECKOUT=1
const testAllowed = () => !stripe && (process.env.NODE_ENV !== "production" || process.env.ALLOW_TEST_CHECKOUT === "1");

export const metadata = { title: "Test checkout" };

export default async function TestCheckout({ searchParams }: { searchParams: Promise<{ product?: string; back?: string }> }) {
  const sp = await searchParams;
  const v = await requireViewer("/pricing");
  const p = getProduct(sp.product ?? "");
  if (!p || !testAllowed()) redirect("/pricing");
  const back = safePath(sp.back, p.kind === "coins" ? "/wallet" : "/account");

  const trial = p.id === "pass_month" ? await freeMonthOffer(v.id) : null;

  async function pay() {
    "use server";
    const viewer = await requireViewer("/pricing");
    if (!testAllowed()) redirect("/pricing");
    const t = p!.id === "pass_month" ? await freeMonthOffer(viewer.id) : null;
    if (t) {
      await startReferralTrial(viewer.id, "test", uid("test"), t.days);
      redirect(`${back}${back.includes("?") ? "&" : "?"}paid=1`);
    }
    await fulfill(viewer.id, p!.id, "test", uid("test"), p!.kind === "pass" ? p!.introCents ?? p!.priceCents : p!.priceCents);
    redirect(`${back}${back.includes("?") ? "&" : "?"}paid=1`);
  }

  return (
    <div className="grid min-h-dvh place-items-center px-6">
      <div className="glass-strong w-full max-w-md rounded-[20px] p-8">
        <Logo />
        <p className="mt-8 rounded-2xl bg-warn/10 px-4 py-3 text-xs text-warn">
          Test checkout. Stripe keys aren&apos;t set yet, so no card is charged. Add STRIPE_SECRET_KEY to .env.local to switch to real payments.
        </p>
        <p className="mt-6 text-sm text-mute">{v.email}</p>
        <h1 className="mt-1 text-2xl font-semibold">
          {p.kind === "coins" ? `${(p.coins + p.bonus).toLocaleString()} coins` : `Flimzo Pass · ${p.name}`}
        </h1>
        {trial ? (
          <>
            <p className="mt-1 text-4xl font-semibold tracking-tight">$0.00 today</p>
            <p className="mt-2 text-sm text-mute">First {trial.days} days free, a gift from {trial.partner}. Then {money(p.priceCents)} a month, renews automatically. Cancel anytime before {daysFromNow(trial.days).toLocaleDateString("en-US", { month: "long", day: "numeric" })} and you pay nothing.</p>
          </>
        ) : (
          <p className="mt-1 text-4xl font-semibold tracking-tight">{money(p.kind === "pass" ? p.introCents ?? p.priceCents : p.priceCents)}</p>
        )}
        <form action={pay} className="mt-8">
          <button className="btn btn-primary h-12 w-full">{trial ? "Start free month" : "Complete test purchase"}</button>
        </form>
        <Link href={back} className="btn mt-2 w-full text-mute">Cancel</Link>
        <p className="mt-6 flex items-center justify-center gap-2 text-xs text-mute"><ShieldCheck size={14} /> Secure payments by Stripe</p>
      </div>
    </div>
  );
}
