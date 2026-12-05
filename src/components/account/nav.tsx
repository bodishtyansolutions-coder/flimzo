"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const ITEMS = [
  ["/account", "Overview"],
  ["/account/settings", "Settings"],
  ["/account/billing", "Billing"],
  ["/account/security", "Security"],
  ["/account/privacy", "Privacy and data"],
] as const;

export function AccountNav() {
  const path = usePathname();
  return (
    <nav className="no-scrollbar -mx-5 flex gap-1 overflow-x-auto px-5 lg:mx-0 lg:flex-col lg:gap-0.5 lg:px-0" aria-label="Account">
      {ITEMS.map(([href, label]) => {
        const on = path === href;
        return (
          <Link
            key={href}
            href={href}
            aria-current={on ? "page" : undefined}
            className={cn(
              "shrink-0 whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium transition-colors lg:rounded-[10px] lg:px-3",
              on ? "bg-white text-black lg:bg-white/[0.07] lg:text-white" : "text-white/56 hover:text-white",
            )}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
