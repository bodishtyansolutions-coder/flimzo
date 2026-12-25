"use client";
import { Play, Stop } from "@phosphor-icons/react";
import clsx from "clsx";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { resumePilot, saveSite, startPilot, stopPilot } from "@/lib/actions";
import type { PilotPlan, PilotStep } from "@/lib/db/schema";
import { usd } from "@/lib/format";
import { isFree, MODELS } from "@/lib/models";
import { Note, useAct } from "./ui";

export type PilotRow = { episodeId: string; number: number; title: string; state: "waiting" | "working" | "needs_you" | "done" | "stopped"; step: PilotStep; note: string; spent: number; budget: number };
const STEPS: Record<PilotStep, string> = { film: "Sending the scenes", wait: "Filming", cut: "Putting it together", sound: "Sound", sharpen: "Sharpening", make: "Making the file", languages: "Subtitles in every language", send: "Sending to Theater Suite" };
const STATES = { waiting: "In line", working: "", needs_you: "Needs you", done: "Finished", stopped: "Stopped" };

/** From the script to a finished episode, inside a budget. It stops and asks when something needs a decision. */
export function Autopilot({ seasonId, site, episodes, rows, connected, paidOn }: { seasonId: string; site: string; episodes: { id: string; number: number; title: string; scenes: number }[]; rows: PilotRow[]; connected: string[]; paidOn: boolean }) {
  const router = useRouter();
  const { busy, run, note } = useAct();
  const usable = MODELS.filter((m) => m.id !== "blender" && (m.provider === "practice" || connected.includes(m.provider)));
  const ready = episodes.filter((e) => e.scenes > 0);
  const [from, setFrom] = useState(ready[0]?.number ?? 1);
  const [to, setTo] = useState(ready[0]?.number ?? 1);
  const [typedSite, setSite] = useState(site);
  const [plan, setPlan] = useState<PilotPlan>({ model: usable.find((m) => !isFree(m))?.id ?? "practice", budget: 25, sound: connected.includes("wavespeed"), sharpen: false, languages: connected.includes("deepseek"), send: false, opening: connected.includes("blender") });
  const chosen = ready.filter((e) => e.number >= from && e.number <= to && !rows.some((r) => r.episodeId === e.id && (r.state === "working" || r.state === "waiting")));
  const going = rows.some((r) => r.state === "working" || r.state === "waiting");
  useEffect(() => {
    if (!going) return;
    const t = setInterval(() => router.refresh(), 4000);
    return () => clearInterval(t);
  }, [going, router]);
  if (!ready.length) return null;
  const options: { key: "opening" | "sound" | "sharpen" | "languages" | "send"; name: string; needs?: string }[] = [
    { key: "opening", name: "Opening views from Blender, free", needs: "blender" }, { key: "sound", name: "Sound and music" }, { key: "sharpen", name: "Sharpen every clip", needs: "wavespeed" },
    { key: "languages", name: "Subtitles in every language", needs: "deepseek" }, { key: "send", name: "Send to Theater Suite as a draft", needs: "flimza" },
  ];
  const shown = rows.filter((r) => r.state !== "done").length ? rows : rows.slice(-3);
  return (
    <details className="panel mt-4 p-4" open={rows.length > 0}>
      <summary className="font-semibold">Autopilot <span className="font-normal text-mute">{going ? "is working" : "from script to finished episode"}</span></summary>
      {shown.length > 0 && (
        <ul className="mt-3 divide-y divide-line border-y border-line">
          {shown.map((r) => (
            <li key={r.episodeId} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5">
              <span className="num w-6 text-mute">{r.number}</span>
              <span className="min-w-48 flex-1"><Link href={`/episodes/${r.episodeId}/edit`} className="font-medium hover:underline">{r.title}</Link> <span className={clsx(r.state === "needs_you" ? "text-warn" : r.state === "done" ? "text-good" : "text-soft")}>{STATES[r.state] || STEPS[r.step]}</span>{r.note && <span className="block text-[0.8125rem] text-soft">{r.note}</span>}</span>
              <span className="num text-mute">{usd(r.spent)} of {usd(r.budget)}</span>
              {(r.state === "needs_you" || r.state === "stopped") && <button className="btn" disabled={busy} onClick={() => run(() => resumePilot(r.episodeId))}><Play size={14} weight="fill" aria-hidden /> Go on</button>}
              {r.state === "needs_you" && r.note.includes("for this episode") && <button className="btn btn-quiet" disabled={busy} onClick={() => run(() => resumePilot(r.episodeId, Math.min(200, r.budget + 5)))}>Allow {usd(r.budget + 5)}</button>}
              {(r.state === "working" || r.state === "waiting") && <button className="btn btn-quiet" disabled={busy} onClick={() => run(() => stopPilot(r.episodeId))}><Stop size={14} weight="fill" aria-hidden /> Stop</button>}
            </li>
          ))}
        </ul>
      )}
      <form className="mt-4" onSubmit={(e) => { e.preventDefault(); run(async () => { if (plan.send && typedSite !== site) { const r = await saveSite(seasonId, typedSite); if (!r.ok) return { ok: false, error: "Write the short name of the series on Flimza, such as dracula" }; } return startPilot(chosen.map((x) => x.id), plan); }); }}>
        <div className="flex flex-wrap items-end gap-3">
          <label className="block"><span className="label">From episode</span><input type="number" className="field num !w-24" min={1} value={from} onChange={(e) => { const n = Number(e.target.value); setFrom(n); setTo((x) => Math.max(x, n)); }} /></label>
          <label className="block"><span className="label">To episode</span><input type="number" className="field num !w-24" min={from} value={to} onChange={(e) => setTo(Number(e.target.value))} /></label>
          <label className="block"><span className="label">Model</span><select className="field" value={plan.model} onChange={(e) => setPlan({ ...plan, model: e.target.value })}>{usable.map((m) => <option key={m.id} value={m.id}>{m.name}{isFree(m) ? ", free" : ""}</option>)}</select></label>
          <label className="block"><span className="label">At most, per episode</span><span className="relative block"><span aria-hidden className="absolute left-3 top-1/2 -translate-y-1/2 text-mute">$</span><input type="number" className="field num !w-28 !pl-6" min={0} max={200} step={1} value={plan.budget} onChange={(e) => setPlan({ ...plan, budget: Number(e.target.value) })} /></span></label>
        </div>
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {options.map((o) => { const off = Boolean(o.needs && !connected.includes(o.needs)); return <li key={o.key}><label className={clsx("flex items-center gap-2.5", off && "text-mute")}><input type="checkbox" className="size-4 accent-accent" disabled={off} checked={!off && plan[o.key]} onChange={(e) => setPlan({ ...plan, [o.key]: e.target.checked })} /> {o.name}{off && ", not connected"}</label></li>; })}
        </ul>
        {plan.send && <label className="mt-3 block max-w-xs"><span className="label">Series on Flimza</span><input className="field" value={typedSite} placeholder="dracula" onChange={(e) => setSite(e.target.value)} /></label>}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button className="btn btn-main" disabled={busy || !chosen.length}>Start {chosen.length} {chosen.length === 1 ? "episode" : "episodes"}{plan.budget > 0 && plan.model !== "practice" && chosen.length ? `, at most ${usd(plan.budget * chosen.length)}` : ""}</button>
          <Note note={note} />
        </div>
        <p className="mt-2 max-w-prose text-[0.8125rem] text-mute">One episode at a time. It stops and asks when a face does not match, when a shot fails, or before it would go over the amount. Nothing is published.{!paidOn && plan.model !== "practice" && " Paid services are switched off in Costs, so it will wait."}</p>
      </form>
    </details>
  );
}
