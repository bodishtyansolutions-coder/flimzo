"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { X } from "@/components/icons";
import { SupportChat } from "./chat";

/** Help chat panel. Opened from "Need help?" buttons anywhere via the flimzo:help event. */
export function HelpWidget() {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  useEffect(() => {
    const on = () => setOpen(true);
    window.addEventListener("flimzo:help", on);
    return () => window.removeEventListener("flimzo:help", on);
  }, []);
  useEffect(() => {
    setOpen(false);
  }, [path]);
  if (path.startsWith("/admin") || path === "/support") return null;
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 24 }}
          transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          className="glass-strong fixed bottom-20 right-3 z-[60] w-[min(400px,calc(100vw-1.5rem))] overflow-hidden rounded-[20px] md:bottom-6 md:right-6"
        >
          <button onClick={() => setOpen(false)} aria-label="Close help" className="absolute right-3 top-3 z-10 grid size-8 place-items-center rounded-full text-white/56 hover:bg-white/10 hover:text-white">
            <X size={18} />
          </button>
          <SupportChat compact />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
