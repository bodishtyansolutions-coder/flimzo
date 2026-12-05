"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { NotificationBell } from "./bell";
import { AccountMenu } from "./account-menu";
import { Coins, Search, Shield, UserRound, X } from "@/components/icons";
import { Logo } from "../logo";
import { cn } from "@/lib/utils";

export type ChromeViewer = { name: string; email: string; image?: string | null; role: string; avatar: string; unread: number } | null;

const LINKS = [
  { href: "/", label: "Home" },
  { href: "/discover", label: "Catalog" },
  { href: "/for-you", label: "For You" },
  { href: "/library", label: "My List" },
  { href: "/stories", label: "Stories" },
];

export function Header({ viewer, coins, pass }: { viewer: ChromeViewer; coins: number | null; pass: boolean }) {
  const path = usePathname();
  const router = useRouter();
  const [searching, setSearching] = useState(false);
  const [q, setQ] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    if (searching) input.current?.focus();
  }, [searching]);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 10);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  if (path.startsWith("/for-you")) return null;
  const active = (href: string) => (href === "/" ? path === "/" || path === "/home" : path.startsWith(href));
  const staff = viewer && (viewer.role === "admin" || viewer.role === "support");

  return (
    <header className={cn("sticky top-0 z-50 border-b transition-[background,border-color,backdrop-filter] duration-500", scrolled ? "border-white/[0.06] bg-black/70 backdrop-blur-2xl backdrop-saturate-150" : "border-transparent bg-black")}>
      <nav className="px-page flex h-[66px] items-center gap-10">
        <Logo />
        <div className="hidden h-full items-center gap-7 md:flex">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} className={cn("relative flex h-full items-center text-[15px] font-medium transition-colors duration-300", active(l.href) ? "text-white" : "text-white/56 hover:text-white")}>
              {l.label}
              {active(l.href) && (
                <motion.span layoutId="nav-active" transition={{ type: "spring", stiffness: 380, damping: 32 }} className="absolute -bottom-px left-1/2 h-[2px] w-[140%] -translate-x-1/2 bg-[radial-gradient(closest-side,#0057ff,transparent)]" />
              )}
            </Link>
          ))}
        </div>

        <div className="ml-auto flex h-full items-center gap-5">
          <AnimatePresence initial={false} mode="popLayout">
            {searching ? (
              <motion.form
                key="search"
                initial={{ width: 40, opacity: 0 }}
                animate={{ width: 300, opacity: 1 }}
                exit={{ width: 40, opacity: 0 }}
                transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                onSubmit={(e) => {
                  e.preventDefault();
                  setSearching(false);
                  router.push(`/discover?q=${encodeURIComponent(q)}`);
                }}
                className="flex h-10 items-center gap-2 overflow-hidden rounded-[10px] bg-[rgb(139_136_146/0.24)] px-3"
              >
                <Search size={18} className="shrink-0 text-white/56" />
                <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} onBlur={() => !q && setSearching(false)} placeholder="Series, genres, actors" className="w-full bg-transparent text-[15px] outline-none placeholder:text-white/40" />
                <button type="button" onClick={() => setSearching(false)} aria-label="Close search" className="text-white/56 hover:text-white"><X size={16} /></button>
              </motion.form>
            ) : (
              <motion.button key="icon" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSearching(true)} aria-label="Search" className="grid size-10 place-items-center text-white/78 transition hover:text-white">
                <Search size={20} />
              </motion.button>
            )}
          </AnimatePresence>

          {!pass && (
            <Link href={viewer ? "/pricing" : "/signup?next=/pricing"} className="btn btn-brand btn-sm hidden sm:inline-flex">
              Get Flimzo Pass
            </Link>
          )}
          {viewer ? (
            <>
              <Link href="/wallet" className="hidden items-center gap-2 text-[15px] font-medium text-white/56 transition-colors duration-300 hover:text-white lg:flex">
                <Coins size={18} /> {pass ? "Pass active" : `${(coins ?? 0).toLocaleString()} coins`}
              </Link>
              {staff && (
                <Link href="/admin" aria-label="Admin" className="hidden text-white/56 transition-colors hover:text-white lg:block"><Shield size={19} /></Link>
              )}
              <NotificationBell initialUnread={viewer.unread} />
              <AccountMenu name={viewer.name} email={viewer.email} image={viewer.image} avatar={viewer.avatar} staff={!!staff} coins={coins} pass={pass} />
            </>
          ) : (
            <Link href="/login" className="flex items-center gap-2 text-[15px] font-medium text-white/56 transition-colors duration-300 hover:text-white">
              <UserRound size={20} /> <span className="hidden sm:inline">Sign in</span>
            </Link>
          )}
        </div>
      </nav>
    </header>
  );
}
