"use client";
import Link from "next/link";
import { Children, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "@/components/icons";
import { motion } from "motion/react";
import { cn } from "@/lib/utils";

/** Horizontal row with edge arrows on desktop and snap scrolling on touch. */
export function Rail({ title, href, children, className }: { title: string; href?: string; children: React.ReactNode; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: false });
  const update = () => {
    const el = box.current;
    if (!el) return;
    setEdges({ start: el.scrollLeft < 8, end: el.scrollLeft + el.clientWidth > el.scrollWidth - 8 });
  };
  useEffect(() => {
    update();
  }, []);
  const page = (d: number) => box.current?.scrollBy({ left: d * box.current.clientWidth * 0.82, behavior: "smooth" });
  // An empty row is just a heading over nothing: leave it out.
  if (!Children.toArray(children).length) return null;
  return (
    <motion.section initial={{ opacity: 0, y: 28, filter: "blur(8px)" }} whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }} viewport={{ once: true, margin: "-60px" }} transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }} className={cn("group/rail relative mt-9", className)}>
      <div className="px-page">
        {href ? (
          <Link href={href} className="group/t inline-flex items-center gap-1 text-[1.2rem] font-semibold tracking-[-0.02em] sm:text-[1.375rem]">
            {title}
            <ChevronRight size={20} className="-translate-x-1 text-white/40 opacity-0 transition duration-300 group-hover/t:translate-x-0 group-hover/t:opacity-100" />
          </Link>
        ) : (
          <h3 className="text-[1.2rem] font-semibold tracking-[-0.02em] sm:text-[1.375rem]">{title}</h3>
        )}
      </div>
      <div className="relative mt-3">
        <div ref={box} onScroll={update} className="no-scrollbar px-page flex snap-x snap-mandatory scroll-px-5 gap-2 overflow-x-auto sm:gap-2.5 lg:scroll-px-14">
          {children}
        </div>
        {!edges.start && (
          <button onClick={() => page(-1)} aria-label="Scroll left" className="absolute inset-y-0 left-0 hidden w-14 place-items-center bg-gradient-to-r from-black to-transparent opacity-0 transition group-hover/rail:opacity-100 lg:grid">
            <ChevronLeft size={28} />
          </button>
        )}
        {!edges.end && (
          <button onClick={() => page(1)} aria-label="Scroll right" className="absolute inset-y-0 right-0 hidden w-14 place-items-center bg-gradient-to-l from-black to-transparent opacity-0 transition group-hover/rail:opacity-100 lg:grid">
            <ChevronRight size={28} />
          </button>
        )}
      </div>
    </motion.section>
  );
}
