"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Bell } from "@/components/icons";
import { getNotifications, markNotificationsRead } from "@/lib/actions";
import { cn, timeAgo } from "@/lib/utils";

type Item = Awaited<ReturnType<typeof getNotifications>>["items"][number];

export function NotificationBell({ initialUnread }: { initialUnread: number }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Item[] | null>(null);
  const [unread, setUnread] = useState(initialUnread);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const t = setInterval(() => getNotifications().then((r) => setUnread(r.unread)), 60_000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (!open) return;
    getNotifications().then((r) => setItems(r.items));
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  return (
    <div ref={box} className="relative">
      <button onClick={() => setOpen((o) => !o)} aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`} aria-expanded={open} className="relative grid size-9 place-items-center text-white/56 transition-colors hover:text-white">
        <Bell size={20} />
        {unread > 0 && <span className="absolute right-0.5 top-0.5 grid min-w-4 place-items-center rounded-full bg-accent px-1 text-[10px] font-semibold leading-4 text-white">{unread > 9 ? "9+" : unread}</span>}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-x-3 top-[70px] z-50 origin-top-right overflow-hidden rounded-[18px] border border-white/10 bg-[#0b0b0d] shadow-[0_30px_80px_-20px_rgba(0,0,0,0.9)] sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-[380px]"
          >
            <div className="flex items-center justify-between border-b border-white/8 px-4 py-3">
              <p className="text-sm font-semibold">Notifications</p>
              {unread > 0 && (
                <button
                  className="text-xs font-medium text-[#8fb3ff] hover:text-white"
                  onClick={async () => {
                    await markNotificationsRead();
                    setUnread(0);
                    setItems((l) => l?.map((i) => ({ ...i, read: true })) ?? null);
                  }}
                >
                  Mark all as read
                </button>
              )}
            </div>
            <div className="no-scrollbar max-h-[60vh] overflow-y-auto">
              {items === null && <div className="space-y-2 p-4">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-12 rounded-xl" />)}</div>}
              {items?.length === 0 && (
                <div className="px-6 py-10 text-center">
                  <p className="text-sm font-medium">You&apos;re all caught up</p>
                  <p className="mt-1 text-xs text-white/50">Save a series to hear when new episodes drop.</p>
                </div>
              )}
              {items?.map((n) => (
                <Link
                  key={n.id}
                  href={n.href ?? "#"}
                  onClick={() => {
                    setOpen(false);
                    if (!n.read) {
                      markNotificationsRead(n.id);
                      setUnread((u) => Math.max(0, u - 1));
                    }
                  }}
                  className={cn("flex gap-3 px-4 py-3 transition-colors hover:bg-white/[0.04]", !n.read && "bg-accent/[0.06]")}
                >
                  <span className="relative size-11 shrink-0 overflow-hidden rounded-lg bg-ink-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {n.image && <img src={n.image} alt="" className="size-full object-cover" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium leading-snug">{n.title}</span>
                    {n.body && <span className="mt-0.5 line-clamp-2 block text-xs text-white/56">{n.body}</span>}
                    <span className="mt-1 block text-[11px] text-white/40">{timeAgo(n.createdAt)}</span>
                  </span>
                  {!n.read && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-accent" />}
                </Link>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
