"use client";
import { useRef, useState } from "react";
import { Upload, Link2, Trash2, Loader2 } from "@/components/icons";
import { uploadFile, type Kind } from "./upload";
import { cn } from "@/lib/utils";

/** One artwork / video slot: drag and drop, pick a file, or paste a link. */
export function AssetField({ label, hint, kind, value, aspect, onChange, accept }: { label: string; hint: string; kind: Kind; value: string; aspect: string; onChange: (url: string) => Promise<void> | void; accept: string }) {
  const [busy, setBusy] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const [paste, setPaste] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const isVideo = kind === "trailer" || kind === "video";
  const take = async (f?: File | null) => {
    if (!f) return;
    setErr(null);
    setBusy(0);
    try {
      const url = await uploadFile(f, kind, (p) => setBusy(p));
      await onChange(url);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm font-medium">{label}</p>
        <p className="text-xs text-white/40">{hint}</p>
      </div>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          take(e.dataTransfer.files[0]);
        }}
        className={cn(
          "group relative mt-2 overflow-hidden rounded-[14px] border border-dashed bg-black/40 transition-colors",
          over ? "border-accent bg-accent/10" : "border-white/15",
          kind === "logo" && "bg-[repeating-conic-gradient(#151518_0%_25%,#0c0c0e_0%_50%)] [background-size:20px_20px]",
        )}
        style={{ aspectRatio: aspect }}
      >
        {value ? (
          isVideo ? (
            <video src={value} controls muted playsInline className="absolute inset-0 size-full bg-black object-contain" />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={value} alt={label} className={cn("absolute inset-0 size-full", kind === "logo" ? "object-contain p-4" : "object-cover")} />
          )
        ) : (
          <button type="button" onClick={() => input.current?.click()} className="absolute inset-0 grid place-items-center text-center text-sm text-white/50 hover:text-white">
            <span>
              <Upload size={22} className="mx-auto mb-2" />
              Drop a file or click to upload
            </span>
          </button>
        )}
        {busy !== null && (
          <div className="absolute inset-0 grid place-items-center bg-black/70">
            <div className="w-2/3 text-center">
              <Loader2 size={20} className="mx-auto animate-spin" />
              <div className="mt-3 h-1 overflow-hidden rounded-full bg-white/15"><div className="h-full bg-accent transition-[width]" style={{ width: `${Math.round(busy * 100)}%` }} /></div>
              <p className="mt-2 text-xs text-white/60">{Math.round(busy * 100)}%</p>
            </div>
          </div>
        )}
      </div>
      <input ref={input} type="file" accept={accept} className="hidden" onChange={(e) => take(e.target.files?.[0])} />
      <div className="mt-2 flex flex-wrap gap-1.5">
        <button type="button" onClick={() => input.current?.click()} className="btn btn-glass btn-sm h-8 gap-1.5 px-3 text-xs"><Upload size={14} /> {value ? "Replace" : "Upload"}</button>
        <button type="button" onClick={() => setPaste((p) => !p)} className="btn btn-glass btn-sm h-8 gap-1.5 px-3 text-xs"><Link2 size={14} /> Link</button>
        {value && <button type="button" onClick={() => onChange("")} className="btn btn-sm h-8 gap-1.5 bg-white/[0.04] px-3 text-xs text-white/60 hover:text-[#ff8b8e]"><Trash2 size={14} /> Remove</button>}
      </div>
      {paste && (
        <form
          className="mt-2 flex gap-1.5"
          onSubmit={async (e) => {
            e.preventDefault();
            const u = String(new FormData(e.currentTarget).get("u") ?? "").trim();
            if (u) {
              await onChange(u);
              setPaste(false);
            }
          }}
        >
          <input name="u" placeholder="https://" className="input h-9 text-sm" />
          <button className="btn btn-brand btn-sm h-9">Use</button>
        </form>
      )}
      {err && <p className="mt-2 text-xs text-[#ff8b8e]">{err}</p>}
    </div>
  );
}
