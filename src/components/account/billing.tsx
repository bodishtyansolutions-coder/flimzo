"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setAutoRenew } from "@/lib/account";

export function RenewButton({ autoRenew, until }: { autoRenew: boolean; until: string }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  const [pending, start] = useTransition();
  const run = (on: boolean) =>
    start(async () => {
      await setAutoRenew(on);
      setConfirm(false);
      router.refresh();
    });
  if (!autoRenew)
    return (
      <button disabled={pending} onClick={() => run(true)} className="btn btn-brand btn-sm">
        Resume Pass
      </button>
    );
  return confirm ? (
    <div className="flex w-full flex-wrap items-center justify-between gap-3 rounded-[14px] border border-white/10 bg-white/[0.03] p-4 sm:w-auto">
      <p className="text-sm text-white/70">You keep the Pass until {until}. After that, locked episodes use coins again.</p>
      <div className="flex gap-2">
        <button onClick={() => setConfirm(false)} className="btn btn-glass btn-sm">Keep Pass</button>
        <button disabled={pending} onClick={() => run(false)} className="btn btn-sm bg-white/10 text-bad hover:bg-white/15">Cancel Pass</button>
      </div>
    </div>
  ) : (
    <button onClick={() => setConfirm(true)} className="btn btn-glass btn-sm">Cancel Pass</button>
  );
}
