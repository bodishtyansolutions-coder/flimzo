"use client";
import { useMemo, useState } from "react";
import { Search, ChevronDown } from "@/components/icons";
import type { Faq } from "@/lib/faq";
import { cn } from "@/lib/utils";

export function HelpSearch({ items }: { items: Faq[] }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<number | null>(null);
  const hits = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return [];
    const words = t.split(/\s+/);
    return items
      .map((f, i) => ({ f, i, score: words.reduce((a, w) => a + (f.q.toLowerCase().includes(w) ? 3 : 0) + (f.a.toLowerCase().includes(w) ? 1 : 0), 0) }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 8);
  }, [q, items]);
  return (
    <div className="mx-auto mt-8 max-w-2xl text-left">
      <label className="relative block">
        <Search size={20} className="absolute left-5 top-1/2 -translate-y-1/2 text-white/40" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search help, like “cancel pass” or “coins”" aria-label="Search help" className="h-14 w-full rounded-full border border-white/10 bg-white/[0.04] pl-14 pr-5 text-base outline-none transition focus:border-accent focus:ring-4 focus:ring-accent/20" />
      </label>
      {q.trim() && (
        <div className="card mt-3 overflow-hidden">
          {hits.length === 0 && <p className="px-6 py-5 text-sm text-white/56">No answers match that. Try other words, or talk to us below.</p>}
          {hits.map(({ f, i }) => (
            <div key={i} className="border-b border-white/[0.06] last:border-0">
              <button onClick={() => setOpen(open === i ? null : i)} className="flex w-full items-center justify-between gap-4 px-6 py-4 text-left text-[15px] font-medium">
                {f.q}
                <ChevronDown size={16} className={cn("shrink-0 text-white/40 transition-transform", open === i && "rotate-180")} />
              </button>
              {open === i && <p className="px-6 pb-5 text-sm leading-relaxed text-white/70">{f.a}</p>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
