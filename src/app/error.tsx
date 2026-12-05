"use client";
import Link from "next/link";
import { useEffect } from "react";
import posthog from "posthog-js";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
    posthog.captureException(error);
  }, [error]);
  return (
    <div className="relative isolate grid min-h-[80vh] place-items-center overflow-hidden px-6 text-center">
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute left-1/2 top-[-20%] h-[520px] w-[80vw] max-w-[900px] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(0,87,255,0.22),transparent)] blur-2xl" />
        <div className="grid-bg absolute inset-0 [mask-image:radial-gradient(ellipse_at_50%_30%,black,transparent_70%)]" />
      </div>
      <div className="animate-fade-up">
        <p className="eyebrow">Something broke</p>
        <h1 className="mt-4 text-[clamp(3rem,9vw,7rem)] font-semibold leading-none tracking-[-0.06em]">Plot twist.</h1>
        <p className="mx-auto mt-4 max-w-md text-white/56">That wasn&apos;t supposed to happen. Try again, and if it keeps happening, let us know.</p>
        {error.digest && <p className="mt-3 font-mono text-xs text-white/30">Ref {error.digest}</p>}
        <div className="mt-8 flex flex-wrap justify-center gap-2">
          <button onClick={reset} className="btn btn-brand h-11 px-6">Try again</button>
          <Link href="/" className="btn btn-glass h-11 px-6">Back to Flimza</Link>
          <Link href="/status" className="btn btn-glass h-11 px-6">Platform status</Link>
        </div>
      </div>
    </div>
  );
}
