"use client";
import { useState } from "react";

/** How much a partner could earn: paying fans × average monthly spend × rate. */
export function EarningsCalculator({ rate, monthCents }: { rate: number; monthCents: number }) {
  const [fans, setFans] = useState(100);
  const [months, setMonths] = useState(6);
  const perFan = (monthCents / 100) * (rate / 100);
  const monthly = fans * perFan;
  const fmt = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_0.8fr] lg:items-center">
      <div className="space-y-8">
        <label className="block">
          <span className="flex items-baseline justify-between text-sm text-white/60">Paying fans you bring <b className="text-2xl font-semibold tracking-tight text-white tabular-nums">{fans.toLocaleString()}</b></span>
          <input type="range" min={10} max={2000} step={10} value={fans} onChange={(e) => setFans(Number(e.target.value))} className="mt-3 w-full accent-[#0057ff]" aria-label="Paying fans" />
        </label>
        <label className="block">
          <span className="flex items-baseline justify-between text-sm text-white/60">Months they stay subscribed <b className="text-2xl font-semibold tracking-tight text-white tabular-nums">{months}</b></span>
          <input type="range" min={1} max={24} value={months} onChange={(e) => setMonths(Number(e.target.value))} className="mt-3 w-full accent-[#0057ff]" aria-label="Months subscribed" />
        </label>
        <p className="text-xs leading-relaxed text-white/40">Based on the Monthly Pass at ${(monthCents / 100).toFixed(2)} and a {rate}% share. Your fans&apos; first month is free, so earnings start from their first paid month. Coin purchases earn you {rate}% too.</p>
      </div>
      <div className="rounded-[22px] border border-accent/40 bg-[linear-gradient(180deg,rgba(0,87,255,0.16),#070709_70%)] p-8">
        <p className="eyebrow">You could earn</p>
        <p className="mt-3 text-6xl font-semibold tracking-[-0.05em] tabular-nums">{fmt(monthly)}</p>
        <p className="mt-1 text-sm text-white/56">every month</p>
        <div className="mt-6 h-px bg-white/10" />
        <p className="mt-6 text-3xl font-semibold tracking-[-0.04em] tabular-nums">{fmt(monthly * Math.max(0, months - 1))}</p>
        <p className="mt-1 text-sm text-white/56">over {months} months, after the free first month</p>
      </div>
    </div>
  );
}
