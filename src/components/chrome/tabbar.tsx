"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, Compass, Flame, Home, UserRound } from "@/components/icons";
import { cn } from "@/lib/utils";

export function TabBar({ signedIn }: { signedIn: boolean }) {
  const path = usePathname();
  if (path.startsWith("/watch") || path.startsWith("/admin")) return null;
  const items = [
    { href: "/", label: "Home", icon: Home },
    { href: "/discover", label: "Catalog", icon: Compass },
    { href: "/for-you", label: "For You", icon: Flame },
    { href: "/stories", label: "Stories", icon: BookOpen },
    { href: signedIn ? "/account" : "/login", label: signedIn ? "Profile" : "Sign in", icon: UserRound },
  ];
  const active = (h: string) => (h === "/" ? path === "/" || path === "/home" : path.startsWith(h));
  return (
    <nav className={cn("fixed inset-x-0 bottom-0 z-50 flex h-16 items-stretch border-t border-white/6 pb-[env(safe-area-inset-bottom)] md:hidden", path.startsWith("/for-you") ? "bg-black/60 backdrop-blur-xl" : "bg-black")}>
      {items.map(({ href, label, icon: Icon }) => (
        <Link key={label} href={href} className={cn("flex flex-1 flex-col items-center justify-center gap-1 text-[10px] font-medium transition-colors", active(href) ? "text-white" : "text-white/45")}>
          <Icon size={21} strokeWidth={active(href) ? 2.2 : 1.8} />
          {label}
        </Link>
      ))}
    </nav>
  );
}
