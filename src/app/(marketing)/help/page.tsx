import Link from "next/link";
import { PageHero } from "@/components/page-hero";
import { HelpSearch } from "@/components/support/help-search";
import { Coins, UserRound, Play, Gift, Shield, MessageCircle, Activity, Receipt } from "@/components/icons";
import { FAQ, FAQ_TOPICS } from "@/lib/faq";

export const metadata = { title: "Help center" };

const ICON: Record<string, React.ReactNode> = {
  "Getting started": <Play size={20} />,
  "Coins and Pass": <Coins size={20} />,
  Rewards: <Gift size={20} />,
  Account: <UserRound size={20} />,
  Watching: <Play size={20} />,
  Community: <MessageCircle size={20} />,
};

const QUICK: [string, string, React.ReactNode][] = [
  ["/account/billing", "Cancel or manage Flimzo Pass", <Receipt key="b" size={18} />],
  ["/forgot-password", "Reset your password", <Shield key="p" size={18} />],
  ["/account/privacy", "Download or delete your data", <Shield key="d" size={18} />],
  ["/status", "Check platform status", <Activity key="s" size={18} />],
];

export default function Help() {
  return (
    <div className="px-page mx-auto max-w-[1200px]">
      <PageHero center eyebrow="Help center" title={<>How can we <span className="text-white/40">help?</span></>}>
        <HelpSearch items={FAQ} />
      </PageHero>
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {FAQ_TOPICS.map((t) => {
          const list = FAQ.filter((f) => f.topic === t);
          return (
            <Link key={t} href={`/faq?topic=${encodeURIComponent(t)}`} className="card card-hover p-6">
              <span className="grid size-10 place-items-center rounded-full bg-accent/15 text-accent">{ICON[t] ?? <Play size={20} />}</span>
              <p className="mt-5 text-lg font-semibold">{t}</p>
              <ul className="mt-2 space-y-1 text-sm text-white/56">
                {list.slice(0, 3).map((f) => <li key={f.q} className="truncate">{f.q}</li>)}
              </ul>
              <p className="mt-3 text-xs text-white/40">{list.length} articles</p>
            </Link>
          );
        })}
      </section>
      <section className="mt-12">
        <p className="eyebrow">Quick actions</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {QUICK.map(([href, t, icon]) => (
            <Link key={href} href={href} className="card card-hover flex items-center gap-3 p-5 text-[15px] font-medium">
              <span className="text-white/50">{icon}</span> {t}
            </Link>
          ))}
        </div>
      </section>
      <section className="card relative mt-12 overflow-hidden p-8 text-center sm:p-12">
        <div className="pointer-events-none absolute inset-x-0 -top-40 mx-auto size-[480px] rounded-full bg-[radial-gradient(closest-side,rgba(0,87,255,0.25),transparent)]" />
        <p className="relative text-2xl font-semibold tracking-[-0.03em]">Still stuck?</p>
        <p className="relative mt-2 text-sm text-white/56">Chat with Flimzo Help for instant answers, or ask for a person.</p>
        <div className="relative mt-6 flex flex-wrap justify-center gap-2">
          <Link href="/support" className="btn btn-brand">Chat with us</Link>
          <Link href="/contact" className="btn btn-glass">Email the team</Link>
        </div>
      </section>
    </div>
  );
}
