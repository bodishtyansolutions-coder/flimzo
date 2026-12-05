import { cn } from "@/lib/utils";

/** Page opener shared by every page: mono-style eyebrow, big tight title, soft blue light and a fading grid. */
export function PageHero({ eyebrow, title, sub, children, center, className }: { eyebrow: string; title: React.ReactNode; sub?: React.ReactNode; children?: React.ReactNode; center?: boolean; className?: string }) {
  return (
    <header className={cn("relative isolate pb-10 pt-10 sm:pb-14 sm:pt-16", center && "text-center", className)}>
      <div aria-hidden className="pointer-events-none absolute inset-x-0 -top-24 -z-10 h-[420px] overflow-hidden">
        <div className={cn("absolute top-[-40%] h-full w-[70vw] max-w-[900px] rounded-full bg-[radial-gradient(closest-side,rgba(0,87,255,0.28),transparent)] blur-2xl", center ? "left-1/2" : "left-[30%]")} style={{ animation: "breathe 10s ease-in-out infinite" }} />
        <div className="grid-bg absolute inset-0 [mask-image:radial-gradient(ellipse_at_50%_0%,black,transparent_70%)]" />
      </div>
      <div className="animate-fade-up">
        <p className="eyebrow">{eyebrow}</p>
        <h1 className={cn("mt-4 max-w-4xl text-balance text-[clamp(2.4rem,5.5vw,4.5rem)] font-semibold leading-[0.95] tracking-[-0.05em]", center && "mx-auto")}>{title}</h1>
        {sub && <p className={cn("mt-4 max-w-xl text-[15px] leading-relaxed text-white/56 sm:text-base", center && "mx-auto")}>{sub}</p>}
        {children}
      </div>
    </header>
  );
}
