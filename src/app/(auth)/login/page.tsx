import { safePath } from "@/lib/utils";
import Link from "next/link";
import { Suspense } from "react";
import { LoginForm } from "@/components/auth/forms";
import { SocialButtons } from "@/components/auth/social";
import { env } from "@/lib/env";

export const metadata = { title: "Sign in" };

export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string; reset?: string; link?: string; error?: string }> }) {
  const sp = await searchParams;
  return (
    <div className="animate-fade-up">
      <p className="eyebrow">Sign in</p>
      <h1 className="mt-3 text-[2.5rem] font-semibold leading-[1] tracking-[-0.045em]">Welcome back.</h1>
      <p className="mt-3 text-[15px] text-white/56">Pick up exactly where you left off.</p>
      {sp.reset && <p className="mt-6 rounded-[12px] bg-good/10 px-4 py-3 text-sm text-good">Password updated. Sign in with your new password.</p>}
      {(sp.link || sp.error) && <p className="mt-6 rounded-[12px] bg-bad/10 px-4 py-3 text-sm text-bad">That link has expired or was already used. Ask for a new one below.</p>}
      <div className="mt-9">
        <SocialButtons google={!!env.google} apple={!!env.apple} next={safePath(sp.next)} />
        <Suspense>
          <LoginForm />
        </Suspense>
      </div>
      <p className="mt-8 text-[14px] text-white/45">
        New to Flimzo? <Link href={`/signup${sp.next ? `?next=${encodeURIComponent(safePath(sp.next))}` : ""}`} className="font-medium text-white underline-offset-4 hover:underline">Create an account</Link>
      </p>
    </div>
  );
}
