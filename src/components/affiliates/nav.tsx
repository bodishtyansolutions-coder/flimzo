import Link from "next/link";
import { cn } from "@/lib/utils";

export function AffNav({ active, pending }: { active: "overview" | "applications" | "payouts"; pending: number }) {
  const items = [
    ["overview", "/admin/affiliates", "Overview"],
    ["applications", "/admin/affiliates/applications", "Partners and applications"],
    ["payouts", "/admin/affiliates/payouts", "Payouts"],
  ] as const;
  return (
    <header className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Affiliate Suite</p>
          <h1 className="mt-2 text-[2.2rem] font-semibold leading-none tracking-[-0.04em]">Partner program</h1>
        </div>
        <div className="flex gap-2">
          <Link href="/partners" target="_blank" className="btn btn-glass btn-sm">Program page</Link>
          <Link href="/partners/terms" target="_blank" className="btn btn-glass btn-sm">Terms</Link>
        </div>
      </div>
      <nav className="flex flex-wrap gap-2">
        {items.map(([k, href, label]) => (
          <Link key={k} href={href} className={cn("rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors", active === k ? "bg-white text-black" : "bg-white/[0.06] text-white/70 hover:text-white")}>
            {label}
            {k === "applications" && pending > 0 && <span className="ml-2 rounded-full bg-accent px-1.5 py-0.5 text-[11px] text-white">{pending}</span>}
          </Link>
        ))}
      </nav>
    </header>
  );
}
