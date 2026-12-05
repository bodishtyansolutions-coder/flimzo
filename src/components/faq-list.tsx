"use client";
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Plus, Search } from "@/components/icons";
import type { Faq } from "@/lib/faq";
import { cn } from "@/lib/utils";

export function FaqList({ items, topics, initialTopic }: { items: Faq[]; topics: string[]; initialTopic?: string }) {
  const [q, setQ] = useState("");
  const [topic, setTopic] = useState<string | null>(initialTopic && topics.includes(initialTopic) ? initialTopic : null);
  const [open, setOpen] = useState<number | null>(0);
  const list = items.filter((f) => (!topic || f.topic === topic) && (!q || (f.q + f.a).toLowerCase().includes(q.toLowerCase())));
  return (
    <div className="mt-10">
      <label className="glass flex h-14 items-center gap-3 rounded-full px-5">
        <Search size={18} className="text-mute" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search questions" className="w-full bg-transparent outline-none placeholder:text-mute" />
      </label>
      <div className="no-scrollbar mt-5 flex gap-2 overflow-x-auto">
        {[null, ...topics].map((t) => (
          <button key={t ?? "all"} onClick={() => setTopic(t)} className={cn("pill h-9 shrink-0 px-4 text-sm", topic === t && "bg-white text-black")}>{t ?? "All"}</button>
        ))}
      </div>
      <div className="mt-8 space-y-3">
        {list.map((f) => {
          const i = items.indexOf(f);
          const isOpen = open === i;
          return (
            <div key={f.q} className="card overflow-hidden">
              <button onClick={() => setOpen(isOpen ? null : i)} className="flex w-full items-center justify-between gap-4 p-5 text-left font-medium">
                {f.q}
                <motion.span animate={{ rotate: isOpen ? 45 : 0 }}><Plus size={18} /></motion.span>
              </button>
              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3 }}>
                    <p className="px-5 pb-5 leading-relaxed text-soft">{f.a}</p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
        {list.length === 0 && <p className="py-10 text-center text-mute">No matches. Try another word.</p>}
      </div>
    </div>
  );
}
