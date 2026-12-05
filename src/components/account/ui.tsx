"use client";
import { cn } from "@/lib/utils";

export function Section({ title, desc, children, className }: { title: string; desc?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("card p-6 sm:p-7", className)}>
      <h2 className="text-[17px] font-semibold tracking-[-0.02em]">{title}</h2>
      {desc && <p className="mt-1 text-sm text-white/50">{desc}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}

export function Toggle({ label, desc, on, onChange, disabled }: { label: string; desc?: string; on: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-6 py-3">
      <span>
        <span className="block text-[15px] font-medium">{label}</span>
        {desc && <span className="mt-0.5 block text-sm text-white/50">{desc}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!on)}
        className={cn("relative h-[26px] w-[46px] shrink-0 rounded-full transition-colors duration-300 disabled:opacity-50", on ? "bg-accent" : "bg-white/15")}
      >
        <span className={cn("absolute top-[3px] size-5 rounded-full bg-white shadow transition-transform duration-300", on ? "translate-x-[23px]" : "translate-x-[3px]")} />
      </button>
    </label>
  );
}

export function Row({ label, value, children }: { label: string; value?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 py-3.5">
      <div>
        <p className="text-sm text-white/50">{label}</p>
        {value !== undefined && <p className="mt-0.5 text-[15px] font-medium">{value}</p>}
      </div>
      {children}
    </div>
  );
}

export function Saved({ show }: { show: boolean }) {
  return <span className={cn("text-xs font-medium text-good transition-opacity", show ? "opacity-100" : "opacity-0")}>Saved</span>;
}
