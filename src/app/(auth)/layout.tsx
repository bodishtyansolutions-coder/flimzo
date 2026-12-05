import Link from "next/link";
import { Logo } from "@/components/logo";
import { COMPANY } from "@/lib/env";

/** Sign-in and sign-up: black canvas, a breathing blue light, a fading grid. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-black">
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute left-1/2 top-[-28%] h-[70vh] w-[90vw] max-w-[1100px] rounded-full bg-[radial-gradient(closest-side,rgba(0,87,255,0.38),rgba(0,87,255,0.08)_55%,transparent)] blur-2xl" style={{ animation: "breathe 9s ease-in-out infinite" }} />
        <div className="grid-bg absolute inset-x-0 bottom-0 h-[60vh] [mask-image:linear-gradient(to_top,black,transparent)] [transform:perspective(900px)_rotateX(58deg)] [transform-origin:bottom]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_40%,black_85%)]" />
      </div>

      <header className="px-page relative flex h-[66px] items-center justify-between">
        <Logo />
        <Link href="/" className="text-[15px] font-medium text-white/56 transition-colors hover:text-white">Browse first</Link>
      </header>

      <main className="relative flex flex-1 items-center justify-center px-5 py-12">
        <div className="w-full max-w-[400px]">{children}</div>
      </main>

      <footer className="px-page relative flex flex-wrap items-center justify-between gap-3 py-6 font-mono text-[11px] uppercase tracking-[0.12em] text-white/35">
        <span>© 2026 {COMPANY.legalName}</span>
        <span className="flex items-center gap-5">
          <Link href="/terms" className="hover:text-white">Terms</Link>
          <Link href="/privacy" className="hover:text-white">Privacy</Link>
          <Link href="/status" className="flex items-center gap-2 hover:text-white">
            <span className="relative flex size-1.5"><span className="absolute inset-0 animate-ping rounded-full bg-good opacity-60" /><span className="size-1.5 rounded-full bg-good" /></span>
            All systems normal
          </Link>
        </span>
      </footer>
    </div>
  );
}
