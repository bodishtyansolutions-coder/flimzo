"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { BookOpen, Bookmark, Coins, Gift, LifeBuoy, LogOut, Pencil, Settings, Shield, UserRound, UserCircle, Receipt } from "@/components/icons";
import { authClient } from "@/lib/auth-client";
import { resetIdentity } from "@/components/analytics";
import { Avatar } from "../social/avatar";

export function AccountMenu({ name, email, image, avatar, staff, coins, pass }: { name: string; email: string; image?: string | null; avatar: string; staff: boolean; coins: number | null; pass: boolean }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const router = useRouter();
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  const items: [string, string, React.ReactNode][] = [
    ["/u/me", "My profile", <UserCircle key="p" size={17} />],
    ["/u/me?tab=drafts", "My stories", <BookOpen key="ms" size={17} />],
    ["/stories/new", "Share your story", <Pencil key="sy" size={17} />],
    ["/account", "Account", <UserRound key="a" size={17} />],
    ["/account/settings", "Settings", <Settings key="s" size={17} />],
    ["/account/billing", "Billing and plan", <Receipt key="b" size={17} />],
    ["/library", "My List", <Bookmark key="l" size={17} />],
    ["/wallet", pass ? "Coins · Pass active" : `Coins · ${(coins ?? 0).toLocaleString()}`, <Coins key="c" size={17} />],
    ["/rewards", "Daily rewards", <Gift key="r" size={17} />],
    ["/help", "Help center", <LifeBuoy key="h" size={17} />],
  ];
  if (staff) items.push(["/admin", "Admin panel", <Shield key="ad" size={17} />]);
  return (
    <div ref={box} className="relative">
      <button onClick={() => setOpen((o) => !o)} aria-label="Account menu" aria-expanded={open} className="block rounded-full ring-offset-2 ring-offset-black transition focus-visible:ring-2 focus-visible:ring-accent">
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={image} alt="" className="size-9 rounded-full object-cover" />
        ) : (
          <Avatar name={name} color={avatar} size={36} />
        )}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.18 }}
            className="absolute right-0 top-12 z-50 w-64 origin-top-right overflow-hidden rounded-[18px] border border-white/10 bg-[#0b0b0d] py-1.5 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.9)]"
          >
            <div className="flex items-center gap-3 px-4 py-3">
              <Avatar name={name} color={avatar} size={36} />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{name}</p>
                <p className="truncate text-xs text-white/50">{email}</p>
              </div>
            </div>
            <div className="my-1 h-px bg-white/8" />
            {items.map(([href, label, icon]) => (
              <Link key={href} href={href} onClick={() => setOpen(false)} className="flex items-center gap-3 px-4 py-2.5 text-sm text-white/80 transition-colors hover:bg-white/[0.05] hover:text-white">
                <span className="text-white/50">{icon}</span> {label}
              </Link>
            ))}
            <div className="my-1 h-px bg-white/8" />
            <button
              onClick={async () => {
                const { error } = await authClient.signOut();
                if (!error) resetIdentity();
                setOpen(false);
                router.push("/");
                router.refresh();
              }}
              className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm text-white/80 transition-colors hover:bg-white/[0.05] hover:text-white"
            >
              <span className="text-white/50"><LogOut size={17} /></span> Sign out
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
