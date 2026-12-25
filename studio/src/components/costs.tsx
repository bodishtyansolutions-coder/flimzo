"use client";
import clsx from "clsx";
import { useState } from "react";
import { setLimits } from "@/lib/actions";
import type { Limits } from "@/lib/settings";
import { Note, useAct } from "./ui";

export function CostLimits({ limits }: { limits: Limits }) {
  const [v, setV] = useState({ day: String(limits.dayUsd), tries: String(limits.tries), face: Math.round(limits.faceMin * 100) });
  const { busy, run, note } = useAct();
  const save = (paidOn: boolean) => run(() => setLimits({ paidOn, dayUsd: Number(v.day), tries: Number(v.tries), faceMin: v.face / 100 }), undefined, "Saved");
  return (
    <form className="panel space-y-5 p-4" onSubmit={(e) => { e.preventDefault(); save(limits.paidOn); }}>
      <div className="flex items-center justify-between gap-4">
        <div><h2 className="font-semibold">Paid services</h2><p className="text-[0.8125rem] text-mute">{limits.paidOn ? "On. Shots can spend money, up to your limit." : "Off. Nothing can spend money."}</p></div>
        <button type="button" role="switch" aria-checked={limits.paidOn} aria-label="Paid services" disabled={busy} onClick={() => save(!limits.paidOn)} className={clsx("h-7 w-12 shrink-0 rounded-full p-0.5 transition-colors", limits.paidOn ? "bg-accent" : "bg-white/20")}><span className={clsx("block size-6 rounded-full bg-white transition-transform", limits.paidOn && "translate-x-5")} /></button>
      </div>
      <label className="block"><span className="label">Most to spend in a day, in dollars</span><input className="field num" type="number" min={0} max={1000} step="0.5" required value={v.day} onChange={(e) => setV({ ...v, day: e.target.value })} /></label>
      <label className="block"><span className="label">Tries per shot</span><input className="field num" type="number" min={1} max={6} required value={v.tries} onChange={(e) => setV({ ...v, tries: e.target.value })} /><span className="mt-1 block text-xs text-mute">Each try is paid. After the last one, the shot waits for you.</span></label>
      <label className="block"><span className="label">Face match needed: <span className="num text-white">{v.face}</span></span><input type="range" className="w-full accent-accent" min={30} max={80} value={v.face} onChange={(e) => setV({ ...v, face: Number(e.target.value) })} /><span className="mt-1 block text-xs text-mute">Higher is stricter and costs more retries. 45 is a good start.</span></label>
      <div className="flex items-center gap-3"><button className="btn btn-main" disabled={busy}>Save</button><Note note={note} /></div>
    </form>
  );
}
