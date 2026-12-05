"use client";
import { PageHero } from "@/components/page-hero";
import { useState, useTransition } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Check, Coins, Gift, Copy, Users, Flame } from "@/components/icons";
import { checkIn, claimMission } from "@/lib/actions";
import { cn } from "@/lib/utils";
import { track } from "../analytics";

type M = { id: string; title: string; coins: number; goal: number; value: number; claimed: boolean };

export function Rewards(p: { name: string; ladder: number[]; streak: number; checkedToday: boolean; missions: M[]; coins: number; referralCode: string; referralBonus: number; invites: number; appUrl: string }) {
  const [streak, setStreak] = useState(p.streak);
  const [checked, setChecked] = useState(p.checkedToday);
  const [coins, setCoins] = useState(p.coins);
  const [missions, setMissions] = useState(p.missions);
  const [pop, setPop] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const [pending, start] = useTransition();
  const gain = (n: number) => {
    setCoins((c) => c + n);
    setPop(n);
    setTimeout(() => setPop(null), 1600);
  };
  const link = `${p.appUrl}/signup?ref=${p.referralCode}`;
  return (
    <div className="mx-auto max-w-5xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <PageHero eyebrow="Rewards" title={<>Free coins, <span className="text-white/40">every day.</span></>} sub={`Check in, finish missions and invite friends, ${p.name}.`} className="pb-0 pt-6 sm:pb-0 sm:pt-10" />
        <div className="card relative mb-1 flex items-center gap-2 rounded-full px-5 py-3">
          <Coins className="text-warn" size={20} />
          <span className="text-xl font-semibold tabular-nums">{coins.toLocaleString()}</span>
          <AnimatePresence>
            {pop && (
              <motion.span initial={{ opacity: 0, y: 0 }} animate={{ opacity: 1, y: -30 }} exit={{ opacity: 0 }} className="absolute -top-2 right-4 font-semibold text-good">+{pop}</motion.span>
            )}
          </AnimatePresence>
        </div>
      </div>

      <section className="card relative mt-10 overflow-hidden rounded-[20px] p-6 sm:p-8">
        <div className="pointer-events-none absolute -right-24 -top-24 size-72 rounded-full bg-[radial-gradient(closest-side,rgba(0,87,255,0.28),transparent)]" />
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="flex items-center gap-2 text-sm font-medium text-accent"><Flame size={16} /> {streak}-day streak</p>
            <h2 className="mt-1 text-2xl font-semibold tracking-tight">Daily check-in</h2>
            <p className="mt-1 text-sm text-mute">Come back every day. Day 7 pays {p.ladder[6]} coins.</p>
          </div>
          <button
            disabled={checked || pending}
            onClick={() =>
              start(async () => {
                const r = await checkIn();
                if (r.ok) {
                  setChecked(true);
                  setStreak(r.streak);
                  gain(r.coins);
                  track("daily_check_in_completed", { streak: r.streak, coins: r.coins });
                }
              })
            }
            className={cn("btn h-12 px-7", checked ? "btn-glass" : "btn-brand")}
          >
            {checked ? <><Check size={18} /> Checked in today</> : <><Gift size={18} /> Check in</>}
          </button>
        </div>
        <div className="mt-8 grid grid-cols-7 gap-2 sm:gap-3">
          {p.ladder.map((c, i) => {
            const done = i < streak;
            const isToday = checked ? i === streak - 1 : i === streak;
            return (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.05 }}
                className={cn(
                  "flex flex-col items-center gap-1 rounded-2xl border py-4 text-center",
                  done ? "border-white/0 bg-[image:var(--brand-gradient)]" : "border-white/10 bg-white/5",
                  isToday && !done && "border-white/40",
                  i === 6 && !done && "bg-warn/10",
                )}
              >
                <span className="text-[10px] font-medium uppercase tracking-wider opacity-70">Day {i + 1}</span>
                {done ? <Check size={18} /> : <Coins size={18} className="text-warn" />}
                <span className="text-sm font-semibold">{c}</span>
              </motion.div>
            );
          })}
        </div>
      </section>

      <section className="mt-8 grid gap-4 md:grid-cols-[1.4fr_1fr]">
        <div className="card p-6">
          <h2 className="text-lg font-semibold">Today&apos;s missions</h2>
          <p className="text-sm text-mute">Reset at midnight UTC.</p>
          <div className="mt-5 space-y-3">
            {missions.map((m) => {
              const ready = m.value >= m.goal && !m.claimed;
              return (
                <div key={m.id} className="flex items-center gap-4 rounded-2xl bg-white/4 p-4">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{m.title}</p>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
                      <div className="h-full rounded-full bg-[image:var(--brand-gradient)] transition-all" style={{ width: `${(m.value / m.goal) * 100}%` }} />
                    </div>
                    <p className="mt-1 text-xs text-mute">{m.value} / {m.goal}</p>
                  </div>
                  <button
                    disabled={!ready || pending}
                    onClick={() =>
                      start(async () => {
                        const r = await claimMission(m.id);
                        if (r.ok) {
                          gain(r.coins);
                          setMissions((ms) => ms.map((x) => (x.id === m.id ? { ...x, claimed: true } : x)));
                        }
                      })
                    }
                    className={cn("btn btn-sm shrink-0", m.claimed ? "btn-glass" : ready ? "btn-primary" : "btn-glass")}
                  >
                    {m.claimed ? <Check size={14} /> : <Coins size={14} className={ready ? "" : "text-warn"} />} {m.claimed ? "Claimed" : `+${m.coins}`}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
        <div className="card p-6">
          <span className="grid size-11 place-items-center rounded-2xl bg-white/10"><Users size={20} /></span>
          <h2 className="mt-5 text-lg font-semibold">Invite friends</h2>
          <p className="mt-1 text-sm text-mute">You both get {p.referralBonus} coins when a friend signs up with your code.</p>
          <div className="mt-5 flex items-center gap-2 rounded-2xl border border-dashed border-white/20 p-3">
            <span className="flex-1 text-center font-mono text-xl font-semibold tracking-[0.25em]">{p.referralCode}</span>
          </div>
          <button
            onClick={async () => {
              if (navigator.share) await navigator.share({ title: "Join me on Flimza", text: `Use my code ${p.referralCode} for ${p.referralBonus} free coins`, url: link }).catch(() => {});
              else {
                await navigator.clipboard.writeText(link);
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }
            }}
            className="btn btn-primary mt-3 w-full"
          >
            {copied ? <Check size={16} /> : <Copy size={16} />} {copied ? "Link copied" : "Share invite link"}
          </button>
          <p className="mt-4 text-center text-xs text-mute">{p.invites} {p.invites === 1 ? "friend has" : "friends have"} joined</p>
        </div>
      </section>
    </div>
  );
}
