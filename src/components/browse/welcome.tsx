"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Coins, Flame, Gift } from "@/components/icons";

function greet(h: number) {
  if (h < 5) return "Up late";
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

export function Welcome({ name, coins, pass, streak, checkedToday }: { name: string; coins: number; pass: boolean; streak: number; checkedToday: boolean }) {
  const [hi, setHi] = useState("Welcome back");
  useEffect(() => setHi(greet(new Date().getHours())), []);
  return (
    <section className="px-page flex flex-wrap items-end justify-between gap-4 pb-5 pt-6 sm:pt-8">
      <div className="animate-fade-up">
        <p className="eyebrow">{hi}</p>
        <h1 className="mt-2 text-[clamp(1.9rem,4vw,3rem)] font-semibold leading-none tracking-[-0.05em]">
          {name.split(" ")[0]}<span className="text-white/40">.</span>
        </h1>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Link href="/rewards" className="flex h-10 items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-4 font-medium transition-colors hover:border-white/25">
          {checkedToday ? <Flame size={16} className="text-[#ff7a45]" /> : <Gift size={16} className="text-accent" />}
          {checkedToday ? `${streak}-day streak` : "Claim today's coins"}
        </Link>
        <Link href="/wallet" className="flex h-10 items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-4 font-medium transition-colors hover:border-white/25">
          <Coins size={16} className="text-[#f5c451]" /> {pass ? "Pass active" : coins.toLocaleString()}
        </Link>
      </div>
    </section>
  );
}
