"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Lock } from "@/components/icons";
import { unlockWithPin } from "@/lib/account";

export function PinGate({ title, rating, back }: { title: string; rating: string; back: string }) {
  const router = useRouter();
  const [pin, setPin] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="grid min-h-dvh place-items-center bg-black px-6">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(60%_40%_at_50%_30%,rgba(0,87,255,0.18),transparent)]" />
      <form
        className="relative w-full max-w-sm text-center"
        onSubmit={(e) => {
          e.preventDefault();
          setErr(null);
          start(async () => {
            const r = await unlockWithPin(pin);
            if (r.ok) router.refresh();
            else {
              setErr(r.error);
              setPin("");
            }
          });
        }}
      >
        <span className="mx-auto grid size-14 place-items-center rounded-full bg-white/[0.06]"><Lock size={24} /></span>
        <p className="eyebrow mt-6">Parental controls</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-[-0.04em]">Enter your PIN</h1>
        <p className="mt-2 text-sm text-white/56">{title} is rated {rating}, above this account&apos;s limit.</p>
        <input
          autoFocus
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
          inputMode="numeric"
          autoComplete="off"
          aria-label="PIN"
          placeholder="••••"
          className="input-line mx-auto mt-7 w-40 text-center text-2xl tracking-[0.6em]"
        />
        {err && <p className="mt-3 text-sm text-bad">{err}</p>}
        <button disabled={pending || pin.length !== 4} className="btn btn-brand mt-6 h-12 w-full">Continue</button>
        <Link href={back} className="mt-4 inline-block text-sm text-white/56 hover:text-white">Go back</Link>
        <p className="mt-8 text-xs text-white/40">Forgot it? Change parental controls in <Link href="/account/settings" className="underline">Settings</Link>.</p>
      </form>
    </div>
  );
}
