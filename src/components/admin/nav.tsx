"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, BarChart3, BookOpen, CreditCard, Film, Flag, Gauge, Handshake, MessageSquare, Users } from "@/components/icons";
import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/admin", label: "Overview", icon: Gauge, admin: true },
  { href: "/admin/analytics", label: "Analytics", icon: BarChart3, admin: true },
  { href: "/admin/users", label: "Users", icon: Users, admin: true },
  { href: "/admin/studio", label: "Theater Suite", icon: Film, admin: true },
  { href: "/admin/revenue", label: "Revenue", icon: CreditCard, admin: true },
  { href: "/admin/affiliates", label: "Affiliate Suite", icon: Handshake, admin: true },
  { href: "/admin/stories", label: "Story Suite", icon: BookOpen, admin: false },
  { href: "/admin/comments", label: "Comments", icon: Flag, admin: false },
  { href: "/admin/support", label: "Support inbox", icon: MessageSquare, admin: false },
  { href: "/admin/status", label: "Platform status", icon: Activity, admin: false },
];

export function AdminNav({ admin }: { admin: boolean }) {
  const path = usePathname();
  return (
    <nav className="no-scrollbar flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col lg:pb-0">
      {ITEMS.filter((i) => admin || !i.admin).map(({ href, label, icon: Icon }) => {
        const on = href === "/admin" ? path === "/admin" : path.startsWith(href);
        return (
          <Link key={href} href={href} className={cn("flex shrink-0 items-center gap-3 rounded-[10px] px-3 py-2.5 text-[15px] font-medium transition-colors", on ? "bg-white/10 text-white" : "text-white/56 hover:bg-white/5 hover:text-white")}>
            <Icon size={18} className={on ? "text-accent" : ""} /> {label}
          </Link>
        );
      })}
    </nav>
  );
}
