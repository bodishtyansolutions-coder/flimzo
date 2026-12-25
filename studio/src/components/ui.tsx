"use client";
import clsx from "clsx";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { Result } from "@/lib/actions";

/** Runs a server action, then shows its message or its problem. */
export function useAct() {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const run = (work: () => Promise<Result>, done?: (r: Extract<Result, { ok: true }>) => void, okText = "") => {
    setNote(null);
    start(async () => {
      let r: Result;
      try {
        r = await work();
      } catch {
        r = { ok: false, error: "The studio could not be reached. Try again." };
      }
      if (r.ok) {
        const text = r.message || okText;
        setNote(text ? { ok: true, text } : null);
        done?.(r);
        router.refresh();
      } else setNote({ ok: false, text: r.error });
    });
  };
  return { busy, run, note, setNote };
}

export function Note({ note }: { note: { ok: boolean; text: string } | null }) {
  return (
    <p role="status" className={clsx("text-[0.8125rem]", note ? (note.ok ? "text-good" : "text-bad") : "sr-only")}>
      {note?.text}
    </p>
  );
}

export function Field({ label, value, onChange, rows, placeholder, disabled, hint }: { label: string; value: string; onChange: (v: string) => void; rows?: number; placeholder?: string; disabled?: boolean; hint?: string }) {
  const common = { className: "field", value, placeholder, disabled, onChange: (e: { target: { value: string } }) => onChange(e.target.value) };
  return (
    <label className="block">
      <span className="label">{label}</span>
      {rows ? <textarea rows={rows} {...common} /> : <input {...common} />}
      {hint && <span className="mt-1 block text-xs text-mute">{hint}</span>}
    </label>
  );
}

/** A button that asks once more before deleting. */
export function Sure({ children, onSure, disabled }: { children: React.ReactNode; onSure: () => void; disabled?: boolean }) {
  const [asked, setAsked] = useState(false);
  return (
    <button type="button" disabled={disabled} onBlur={() => setAsked(false)} onClick={() => (asked ? (setAsked(false), onSure()) : setAsked(true))} className={clsx("btn btn-quiet", asked && "!text-bad")}>
      {asked ? "Press again to confirm" : children}
    </button>
  );
}

