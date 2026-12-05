"use client";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { STATUS_META } from "@/lib/studio-meta";

export function Panel({ title, desc, children, action, className }: { title: string; desc?: string; children: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-[18px] border border-white/8 bg-[#070709] p-5 sm:p-6", className)}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[17px] font-semibold tracking-[-0.02em]">{title}</h2>
          {desc && <p className="mt-1 max-w-2xl text-sm text-white/50">{desc}</p>}
        </div>
        {action}
      </div>
      <div className="mt-5">{children}</div>
    </section>
  );
}

export function Field({ label, hint, children, className }: { label: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={cn("block", className)}>
      <span className="flex items-baseline justify-between gap-2 text-sm text-white/60">
        {label}
        {hint && <span className="text-xs text-white/35">{hint}</span>}
      </span>
      <div className="mt-1.5">{children}</div>
    </label>
  );
}

export const inputCls = "w-full rounded-[10px] border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-[15px] outline-none transition focus:border-accent focus:ring-4 focus:ring-accent/15";

export function Chips({ value, onChange, placeholder, suggestions = [] }: { value: string[]; onChange: (v: string[]) => void; placeholder: string; suggestions?: string[] }) {
  const [t, setT] = useState("");
  const add = (x: string) => {
    const v = x.trim();
    if (v && !value.includes(v)) onChange([...value, v]);
    setT("");
  };
  const left = suggestions.filter((s) => !value.includes(s)).slice(0, 10);
  return (
    <div>
      <div className={cn(inputCls, "flex min-h-[46px] flex-wrap items-center gap-1.5 py-2")}>
        {value.map((v) => (
          <span key={v} className="flex items-center gap-1 rounded-full bg-white/10 py-0.5 pl-2.5 pr-1 text-sm">
            {v}
            <button type="button" aria-label={`Remove ${v}`} onClick={() => onChange(value.filter((x) => x !== v))} className="grid size-5 place-items-center rounded-full text-white/60 hover:bg-white/15 hover:text-white">×</button>
          </span>
        ))}
        <input
          value={t}
          onChange={(e) => setT(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault();
              add(t);
            }
            if (e.key === "Backspace" && !t && value.length) onChange(value.slice(0, -1));
          }}
          onBlur={() => t && add(t)}
          placeholder={value.length ? "" : placeholder}
          className="min-w-[120px] flex-1 bg-transparent outline-none"
        />
      </div>
      {left.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {left.map((s) => (
            <button key={s} type="button" onClick={() => add(s)} className="rounded-full border border-white/10 px-2.5 py-0.5 text-xs text-white/60 hover:border-white/30 hover:text-white">+ {s}</button>
          ))}
        </div>
      )}
    </div>
  );
}

export function useFlash() {
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), msg.ok ? 2500 : 6000);
    return () => clearTimeout(t);
  }, [msg]);
  return [msg, setMsg] as const;
}

export function Flash({ msg }: { msg: { ok: boolean; t: string } | null }) {
  if (!msg) return null;
  return <p role="status" className={cn("text-sm", msg.ok ? "text-good" : "text-[#ff8b8e]")}>{msg.t}</p>;
}

export function StatusBadge({ status }: { status: string }) {
  const m = STATUS_META[status] ?? STATUS_META.draft;
  return <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold", m.cls)}><span className="size-1.5 rounded-full bg-current" />{m.label}</span>;
}
