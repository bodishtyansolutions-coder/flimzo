import { safePath } from "@/lib/utils";
import Link from "next/link";
import { Suspense } from "react";
import { Check } from "@/components/icons";
import { SignupForm } from "@/components/auth/forms";
import { SocialButtons } from "@/components/auth/social";
import { env } from "@/lib/env";
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { AFF_COOKIE, getAffiliateSettings } from "@/lib/affiliate";
import { getDb, schema as s } from "@/lib/db";

async function invitedBy() {
  const id = (await cookies()).get(AFF_COOKIE)?.value;
  if (!id) return null;
  const db = await getDb();
  const [a] = await db.select({ name: s.affiliate.displayName, avatar: s.affiliate.avatarUrl, status: s.affiliate.status }).from(s.affiliate).where(eq(s.affiliate.id, id));
  return a && a.status === "approved" ? { ...a, days: (await getAffiliateSettings()).trialDays } : null;
}

export const metadata = { title: "Create your account" };

export default async function Signup({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const sp = await searchParams;
  const partner = await invitedBy();
  return (
    <div className="animate-fade-up">
      {partner && (
        <div className="mb-8 flex items-center gap-3 rounded-[16px] border border-accent/40 bg-accent/10 px-4 py-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[image:var(--brand-gradient)] text-xs font-semibold">{partner.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase()}</span>
          <p className="text-sm text-white/80"><b className="font-semibold text-white">{partner.name}</b> gave you {partner.days === 30 ? "a free month" : `${partner.days} free days`} of Flimza Pass. Create your account to claim it.</p>
        </div>
      )}
      <p className="eyebrow">Create account</p>
      <h1 className="mt-3 text-[2.5rem] font-semibold leading-[1] tracking-[-0.045em]">Start watching.</h1>
      <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-2 font-mono text-[11px] uppercase tracking-[0.12em] text-white/56">
        {["6 free episodes", "100 coins on us", "No card needed"].map((t) => (
          <li key={t} className="flex items-center gap-1.5"><Check size={13} className="text-accent" /> {t}</li>
        ))}
      </ul>
      <div className="mt-9">
        <SocialButtons google={!!env.google} apple={!!env.apple} next={safePath(sp.next)} />
        <Suspense>
          <SignupForm />
        </Suspense>
      </div>
      <p className="mt-6 text-xs leading-relaxed text-white/40">
        By creating an account you agree to the <Link href="/terms" className="underline underline-offset-2">Terms</Link> and <Link href="/privacy" className="underline underline-offset-2">Privacy Policy</Link>. Our founder will send you a few emails; unsubscribe anytime.
      </p>
      <p className="mt-6 text-[14px] text-white/45">
        Already have an account? <Link href="/login" className="font-medium text-white underline-offset-4 hover:underline">Sign in</Link>
      </p>
    </div>
  );
}
