import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Wordmark } from "@/components/logo";
import { getAffiliateByHandle, getAffiliateSettings } from "@/lib/affiliate";
import { listSeries } from "@/lib/catalog";
import { FREE_EPISODES, getProduct } from "@/lib/products";
import { money } from "@/lib/utils";

/*
 * Partner page: flimza.com/<handle>. Built to be tiny and fast: rendered once on the server, cached for 5 minutes,
 * no client components of its own, and a ten-line script that records the visit.
 */
export const revalidate = 300;
export const dynamicParams = true;
export function generateStaticParams() {
  return [];
}

async function load(handle: string) {
  if (!/^[a-z0-9]{3,24}$/i.test(handle)) return null;
  const a = await getAffiliateByHandle(handle);
  if (!a || a.status !== "approved") return null;
  return a;
}

export async function generateMetadata({ params }: { params: Promise<{ handle: string }> }): Promise<Metadata> {
  const a = await load((await params).handle);
  if (!a) return {};
  const title = `${a.displayName} invited you to Flimza`;
  const description = `Your first month of Flimza Pass is free. Binge-worthy vertical series, made for your phone.`;
  return { title: { absolute: title }, description, openGraph: { title, description, url: `/${a.handle}` }, alternates: { canonical: `/${a.handle}` } };
}

export default async function PartnerPage({ params }: { params: Promise<{ handle: string }> }) {
  const a = await load((await params).handle);
  if (!a) notFound();
  const [settings, popular] = await Promise.all([getAffiliateSettings(), listSeries({ sort: "popular" })]);
  const posters = popular.slice(0, 3);
  const month = getProduct("pass_month")!;
  const first = a.displayName.split(/\s+/)[0];
  const initials = a.displayName.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  const next = encodeURIComponent("/pricing");
  const beacon = `fetch("/api/a/visit",{method:"POST",keepalive:true,headers:{"content-type":"application/json"},body:JSON.stringify({handle:${JSON.stringify(a.handle)},path:location.pathname,referrer:document.referrer})}).catch(function(){})`;

  return (
    <div className="relative min-h-dvh overflow-hidden bg-black">
      <div aria-hidden className="pointer-events-none absolute -top-40 right-[-10%] h-[620px] w-[min(620px,100vw)] rounded-full bg-[radial-gradient(closest-side,rgba(0,87,255,0.32),transparent)]" />
      <header className="px-page relative z-10 flex h-[72px] items-center justify-between">
        <Link href="/" aria-label="Flimza home"><Wordmark /></Link>
        <div className="flex items-center gap-2">
          <Link href={`/login?next=${next}`} className="btn btn-sm hidden text-white/70 hover:text-white sm:inline-flex">Sign in</Link>
          <Link href={`/signup?next=${next}`} className="btn btn-brand btn-sm">Start free month</Link>
        </div>
      </header>

      <main className="px-page relative z-10 mx-auto grid max-w-6xl items-center gap-14 pb-20 pt-10 lg:grid-cols-[1.1fr_0.9fr] lg:pt-20">
        <div>
          <div className="inline-flex items-center gap-3 rounded-full border border-white/10 bg-white/[0.04] py-1.5 pl-1.5 pr-4">
            {a.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={a.avatarUrl} alt="" width={32} height={32} className="size-8 rounded-full object-cover" />
            ) : (
              <span className="grid size-8 place-items-center rounded-full bg-[image:var(--brand-gradient)] text-xs font-semibold">{initials}</span>
            )}
            <span className="text-sm text-white/80">Invited by <b className="font-semibold text-white">{a.displayName}</b></span>
          </div>

          <h1 className="mt-7 text-[clamp(2.6rem,6.4vw,5.2rem)] font-semibold leading-[0.98] tracking-[-0.045em]">
            Welcome, {first}&apos;s
            <br />
            <span className="text-white/45">community.</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-white/64">
            {a.headline || `${first} picked Flimza for you: gripping vertical series in 90-second episodes, made for your phone.`}
          </p>

          <ul className="mt-8 grid max-w-lg gap-3 text-[15px] text-white/80 sm:grid-cols-2">
            {[`First month of Pass free`, `Every episode of every series`, `${FREE_EPISODES} episodes always free`, `Cancel anytime`].map((t) => (
              <li key={t} className="flex items-center gap-3">
                <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden><circle cx="10" cy="10" r="10" fill="#0057ff" /><path d="M6 10.4l2.6 2.6L14 7.6" stroke="#fff" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
                {t}
              </li>
            ))}
          </ul>

          <div className="mt-10 flex flex-wrap items-center gap-3">
            <Link href={`/signup?next=${next}`} className="btn btn-brand h-12 px-7 text-[15px]">
              Start your free month
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden><path d="M3 8h9M8.5 4.5L12 8l-3.5 3.5" stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </Link>
            <Link href="/discover" className="btn h-12 px-5 text-[15px] text-white/70 hover:text-white">Browse the catalog</Link>
          </div>
          <p className="mt-4 text-sm text-white/45">
            {settings.trialDays} days free, then {money(month.priceCents)} a month. Card required, cancel before the trial ends and you pay nothing.
          </p>
        </div>

        <div className="relative mx-auto h-[440px] w-full max-w-[420px] sm:h-[520px]" aria-hidden>
          {posters.map((p, i) => (
            <div
              key={p.id}
              className="absolute top-1/2 aspect-[9/16] w-[58%] overflow-hidden rounded-[22px] border border-white/10 bg-[#0b0b0d] shadow-[0_40px_100px_-30px_rgba(0,0,0,1)]"
              style={{ left: `${[21, 0, 42][i]}%`, transform: `translateY(-50%) rotate(${[0, -7, 7][i]}deg) scale(${[1, 0.88, 0.88][i]})`, zIndex: [3, 1, 2][i] }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.poster} alt="" loading={i === 0 ? "eager" : "lazy"} fetchPriority={i === 0 ? "high" : "low"} decoding="async" className="size-full object-cover" />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent p-4 pt-16">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8fb3ff]">{p.genres[0]}</p>
                <p className="mt-1 text-sm font-semibold leading-tight">{p.title}</p>
              </div>
            </div>
          ))}
        </div>
      </main>

      <footer className="px-page relative z-10 mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] py-6 text-xs text-white/40">
        <span>{first} is a Flimza partner and may earn a commission when you subscribe.</span>
        <span className="flex gap-4"><Link href="/terms" className="hover:text-white">Terms</Link><Link href="/privacy" className="hover:text-white">Privacy</Link><Link href="/partners" className="hover:text-white">Become a partner</Link></span>
      </footer>
      <script dangerouslySetInnerHTML={{ __html: beacon }} />
    </div>
  );
}
