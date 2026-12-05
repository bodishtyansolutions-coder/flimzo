import Link from "next/link";
import { Logo } from "@/components/logo";

export default function NotFound() {
  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-black">
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute left-1/2 top-[-30%] h-[70vh] w-[80vw] rounded-full bg-[radial-gradient(closest-side,rgba(0,87,255,0.32),transparent)] blur-2xl" style={{ animation: "breathe 9s ease-in-out infinite" }} />
        <div className="grid-bg absolute inset-0 [mask-image:radial-gradient(ellipse_at_50%_40%,black,transparent_65%)]" />
      </div>
      <header className="px-page relative flex h-[66px] items-center"><Logo /></header>
      <main className="relative flex flex-1 flex-col items-center justify-center px-6 text-center">
        <p className="eyebrow">Error 404</p>
        <h1 className="mt-4 text-[clamp(5rem,18vw,12rem)] font-semibold leading-none tracking-[-0.07em]">Lost<span className="text-accent">.</span></h1>
        <p className="mt-4 max-w-sm text-white/56">This episode doesn&apos;t exist, or it was cut in the edit.</p>
        <div className="mt-8 flex gap-2">
          <Link href="/" className="btn btn-brand px-6">Back to Flimza</Link>
          <Link href="/discover" className="btn btn-glass px-6">Browse the catalog</Link>
        </div>
      </main>
    </div>
  );
}
