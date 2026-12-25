"use client";
import { ArrowClockwise, ArrowRight, Check, Heart, Microphone, Pause, Play, SlidersHorizontal, Stop, WarningCircle, X } from "@phosphor-icons/react";
import clsx from "clsx";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { acceptShot, endOfClip, likeClip, pauseAll, pauseShot, replaceVoices, retryShot, stopShot, type Result } from "@/lib/actions";
import type { Live as Data, LiveShot } from "@/lib/live";
import { usd } from "@/lib/format";
import { Note } from "./ui";

const STATES: Record<string, string> = { waiting: "Waiting", sending: "Sending", rendering: "Rendering", checking: "Checking faces", done: "Done", needs_you: "Needs you", failed: "Failed", stopped: "Stopped" };
const BUSY = ["sending", "rendering", "checking"];
const time = (s: number) => (s < 60 ? `${Math.round(s)} s` : `${Math.floor(s / 60)} min ${String(Math.round(s % 60)).padStart(2, "0")} s`);

/** Asks for the live state every two seconds. Each question also moves production forward. */
function useLive(first: Data) {
  const [data, setData] = useState(first);
  const [lost, setLost] = useState(false);
  const asking = useRef(false);
  const router = useRouter();
  const ask = useCallback(async () => {
    if (asking.current) return;
    asking.current = true;
    try {
      const r = await fetch("/api/live", { cache: "no-store" });
      if (r.status === 401) return router.replace("/login");
      if (!r.ok) throw new Error();
      setData((await r.json()) as Data);
      setLost(false);
    } catch {
      setLost(true);
    } finally {
      asking.current = false;
    }
  }, [router]);
  useEffect(() => {
    const t = setInterval(ask, 2000);
    return () => clearInterval(t);
  }, [ask]);
  return { data, lost, ask };
}

const FILTERS = [
  { id: "all", label: "All", has: () => true },
  { id: "now", label: "In production", has: (s: LiveShot) => s.status === "waiting" || BUSY.includes(s.status) },
  { id: "you", label: "Needs you", has: (s: LiveShot) => s.status === "needs_you" || s.status === "failed" },
  { id: "done", label: "Done", has: (s: LiveShot) => s.status === "done" },
];

export function Live({ first }: { first: Data }) {
  const { data: d, lost, ask } = useLive(first);
  const [filter, setFilter] = useState("all");
  const [open, setOpen] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const waiting = d.shots.filter((s) => s.status === "waiting");
  const allPaused = waiting.length > 0 && waiting.every((s) => s.paused);
  const shown = d.shots.filter(FILTERS.find((f) => f.id === filter)!.has);
  const batches = [...new Map(shown.map((s) => [s.batchId, s.batch]))];
  const count = (...keys: string[]) => keys.reduce((n, k) => n + (d.counts[k] ?? 0), 0);
  const current = d.shots.find((s) => s.id === open);

  return (
    <>
      <header className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <h1 className="text-xl font-semibold">Live production</h1>
        {lost && <p role="status" className="flex items-center gap-1.5 text-warn"><WarningCircle size={17} weight="fill" aria-hidden /> Connection lost, trying again</p>}
        {waiting.length > 0 && (
          <button className="btn ml-auto" disabled={working} onClick={async () => { setWorking(true); await pauseAll(!allPaused).catch(() => {}); await ask(); setWorking(false); }}>
            {allPaused ? <Play size={16} weight="fill" aria-hidden /> : <Pause size={16} weight="fill" aria-hidden />} {allPaused ? "Resume waiting shots" : "Pause waiting shots"}
          </button>
        )}
      </header>

      <dl className="panel mt-5 grid grid-cols-2 gap-px overflow-hidden bg-line md:grid-cols-4 [&>div]:bg-panel [&>div]:p-4 [&_dd]:mt-0.5 [&_dd]:text-2xl [&_dd]:font-semibold [&_dt]:text-[0.8125rem] [&_dt]:text-soft">
        <div><dt>In production</dt><dd>{count("waiting", ...BUSY)}</dd><p className="text-[0.8125rem] text-mute">{count(...BUSY)} being made now</p></div>
        <div><dt>Finished today</dt><dd>{d.today.done}</dd><p className="text-[0.8125rem] text-mute">{d.today.seconds ? `${time(d.today.seconds)} on average` : "Practice clips not counted"}</p></div>
        <div>
          <dt>Spent today</dt><dd>{usd(d.today.spent)}</dd>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10" role="meter" aria-label="Part of today's limit used" aria-valuemin={0} aria-valuemax={d.limits.dayUsd} aria-valuenow={d.today.spent}><div className={clsx("h-full rounded-full", d.today.spent >= d.limits.dayUsd * 0.9 && d.limits.dayUsd > 0 ? "bg-warn" : "bg-accent")} style={{ width: `${d.limits.dayUsd ? Math.min(100, (d.today.spent / d.limits.dayUsd) * 100) : 0}%` }} /></div>
          <p className="mt-1 text-[0.8125rem] text-mute">{d.limits.paidOn ? `of ${usd(d.limits.dayUsd)}` : <Link href="/costs" className="underline underline-offset-2">Paid services are off</Link>}</p>
        </div>
        <div><dt>Cost per finished shot</dt><dd>{d.today.perShot === null ? "None yet" : usd(d.today.perShot)}</dd><p className="text-[0.8125rem] text-mute">Retries included</p></div>
      </dl>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_20rem]">
        <section aria-label="Shots" className="min-w-0">
          <div className="flex gap-1 overflow-x-auto [scrollbar-width:none]" role="group" aria-label="Show">
            {FILTERS.map((f) => {
              const n = d.shots.filter(f.has).length;
              return <button key={f.id} aria-pressed={filter === f.id} onClick={() => setFilter(f.id)} className={clsx("btn btn-quiet", filter === f.id && "!bg-white/10 !text-white")}>{f.label} <span className="num text-mute">{n}</span></button>;
            })}
          </div>
          {!d.shots.length && (
            <div className="panel mt-3 px-6 py-14 text-center">
              <h2 className="font-semibold">Nothing in production</h2>
              <p className="mx-auto mt-1 max-w-sm text-soft">Send a scene from an episode, or compare the models with one shot.</p>
              <div className="mt-4 flex justify-center gap-2"><Link className="btn btn-main" href="/series">Open a series</Link><Link className="btn" href="/test">Model test</Link></div>
            </div>
          )}
          {d.shots.length > 0 && !shown.length && <p className="mt-6 text-mute">No shots here.</p>}
          {batches.map(([id, title]) => {
            const all = d.shots.filter((s) => s.batchId === id);
            return (
              <section key={id} className="mt-5">
                <h2 className="truncate font-semibold">{title} <span className="num ml-1 font-normal text-mute">{all.filter((s) => s.status === "done").length} of {all.length} done</span></h2>
                <ul className="mt-2.5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5">
                  {shown.filter((s) => s.batchId === id).map((s) => <li key={s.id}><Shot s={s} onOpen={() => setOpen(s.id)} /></li>)}
                </ul>
              </section>
            );
          })}
        </section>
        <aside className="space-y-4">
          <Cards gpus={d.gpus} />
          <Days days={d.days} />
          <Models models={d.models} />
        </aside>
      </div>
      {current && <ShotSheet key={current.id} s={current} faceMin={d.limits.faceMin} onClose={() => setOpen(null)} ask={ask} />}
    </>
  );
}

function StateMark({ s }: { s: LiveShot }) {
  const tone = s.status === "done" ? "text-good" : s.status === "needs_you" ? "text-warn" : s.status === "failed" ? "text-bad" : "text-white";
  return (
    <span className={clsx("flex items-center gap-1.5 font-medium", tone)}>
      {s.status === "done" ? <Check size={14} weight="bold" aria-hidden /> : s.status === "needs_you" || s.status === "failed" ? <WarningCircle size={15} weight="fill" aria-hidden /> : BUSY.includes(s.status) ? <span className="size-2 animate-pulse rounded-full bg-accent" aria-hidden /> : null}
      {s.paused && s.status === "waiting" ? "Paused" : STATES[s.status] ?? s.status}
    </span>
  );
}

export function Shot({ s, onOpen }: { s: LiveShot; onOpen: () => void }) {
  const picture = s.poster ?? s.still;
  const busy = BUSY.includes(s.status);
  return (
    <button onClick={onOpen} className="panel block w-full overflow-hidden text-left transition-colors hover:border-white/25">
      <span className="relative block aspect-[4/5] overflow-hidden bg-raised">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {picture && <img src={picture} alt="" className={clsx("h-full w-full object-cover object-top", !s.video && "opacity-35")} />}
        <span className="num absolute left-2 top-2 rounded-md bg-black/70 px-1.5 py-0.5 text-xs font-semibold">{s.number}</span>
        {s.faceScore !== null && <span className="num absolute right-2 top-2 rounded-md bg-black/70 px-1.5 py-0.5 text-xs">Face {Math.max(0, Math.round(s.faceScore * 100))}</span>}
        {s.video && <span className="absolute bottom-2 right-2 grid size-8 place-items-center rounded-full bg-black/70"><Play size={14} weight="fill" aria-label="Play" /></span>}
        {busy && (
          <span className="absolute inset-x-0 bottom-0 h-1 overflow-hidden bg-white/15"><span className={clsx("block h-full bg-accent transition-[width] duration-1000", !s.progress && "w-1/3 animate-pulse")} style={s.progress ? { width: `${s.progress}%` } : undefined} /></span>
        )}
      </span>
      <span className="block space-y-0.5 p-2.5 text-[0.8125rem]">
        <span className="flex justify-between gap-2"><StateMark s={s} />{busy && s.runningFor !== null && <span className="num text-mute">{time(s.runningFor)}</span>}</span>
        <span className="num block truncate text-mute">{s.model}, {s.seconds} s{s.usd > 0 && `, ${usd(s.usd)}`}</span>
        {s.note && <span className="line-clamp-2 text-soft">{s.note}</span>}
      </span>
    </button>
  );
}

export function ShotSheet({ s, faceMin, onClose, ask }: { s: LiveShot; faceMin: number; onClose: () => void; ask: () => Promise<void> | void }) {
  const box = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [prompt, setPrompt] = useState(s.prompt);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => box.current?.showModal(), []);
  const run = async (work: () => Promise<Result>, done?: (r: Extract<Result, { ok: true }>) => void) => {
    setBusy(true);
    const r = await work().catch((): Result => ({ ok: false, error: "The studio could not be reached. Try again." }));
    setNote(r.ok ? (r.message ? { ok: true, text: r.message } : null) : { ok: false, text: r.error });
    if (r.ok) done?.(r);
    await ask();
    setBusy(false);
  };
  const ended = ["done", "needs_you", "failed", "stopped"].includes(s.status);
  return (
    <dialog ref={box} onClose={onClose} onClick={(e) => e.target === box.current && box.current?.close()} aria-label={`Shot ${s.number}`} className="m-auto max-h-[94dvh] w-[min(60rem,94vw)] overflow-y-auto rounded-2xl border border-line bg-panel text-white backdrop:bg-black/75">
      <div className="grid gap-6 p-5 md:grid-cols-[18rem_1fr]">
        <div className="overflow-hidden rounded-xl bg-raised">
          {s.video ? <video src={s.video} poster={s.poster ?? undefined} controls loop playsInline className="max-h-[70dvh] w-full" /> : s.still ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={s.still} alt="" className="w-full opacity-40" />
          ) : <div className="grid aspect-[9/16] place-items-center text-mute">No clip yet</div>}
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0"><h2 className="text-lg font-semibold">Shot {s.number}</h2><p className="truncate text-mute">{s.batch}</p></div>
            <button className="btn btn-quiet" onClick={() => box.current?.close()} aria-label="Close"><X size={18} /></button>
          </div>
          <div><StateMark s={s} />{s.note && <p className="mt-1 text-soft">{s.note}</p>}</div>
          <p className="num text-soft">{s.model}, {s.seconds} s. Try {s.tries} of {s.maxTries}. {s.usd > 0 ? `${usd(s.usd)} so far.` : "Free so far."}</p>
          {s.matches.length > 0 && <p className="text-soft"><span className="label !mb-0.5">Matched to</span>{s.matches.map((n) => `Shot ${n}`).join(", ")}</p>}
          {s.look.length > 0 && <p className="text-soft"><span className="label !mb-0.5">Look</span>{s.look.join(", ")}</p>}
          {s.faces.length > 0 && (
            <div>
              <h3 className="label">Same face as the locked character</h3>
              <ul className="space-y-1">{s.faces.map((f) => (
                <li key={f.name} className="flex justify-between gap-3"><span>{f.name}</span><span className={clsx("num", f.score === null ? "text-mute" : f.score >= faceMin ? "text-good" : "text-bad")}>{f.score === null ? "Face not visible" : `${Math.max(0, Math.round(f.score * 100))}, ${f.score >= faceMin ? "matches" : "does not match"}`}</span></li>
              ))}</ul>
              <p className="mt-1 text-xs text-mute">Needs {Math.round(faceMin * 100)} or more.</p>
            </div>
          )}
          <label className="block"><span className="label">What the shot shows</span><textarea className="field max-h-64" rows={7} value={prompt} readOnly={!ended} onChange={(e) => setPrompt(e.target.value)} /></label>
          <Note note={note} />
          <div className="mt-auto flex flex-wrap gap-2">
            {s.takeId && s.video && <button className="btn" aria-pressed={s.liked} disabled={busy} onClick={() => run(() => likeClip(s.takeId!, !s.liked))}><Heart size={16} weight={s.liked ? "fill" : "regular"} aria-hidden /> {s.liked ? "Liked" : "Like"}</button>}
            {s.takeId && s.video && <button className="btn" disabled={busy} onClick={() => run(() => endOfClip(s.takeId!), (r) => router.push(`/create?from=${s.id}&start=${r.id}`))}><ArrowRight size={16} aria-hidden /> Continue from the end</button>}
            <button className="btn" onClick={() => router.push(`/create?from=${s.id}`)}><SlidersHorizontal size={16} aria-hidden /> Open in Create</button>
            {s.status === "needs_you" && s.video && <button className="btn btn-main" disabled={busy} onClick={() => run(() => acceptShot(s.id))}><Check size={16} weight="bold" aria-hidden /> Use this clip</button>}
            {ended && s.takeId && s.video && /^.* says: "/m.test(s.prompt) && <button className="btn" title="Speaks the lines again in the locked voices and moves the lips to match. Needs Fish Audio and WaveSpeed." disabled={busy} onClick={() => run(() => replaceVoices(s.takeId!, `${s.batch}, shot ${s.number}`))}><Microphone size={16} aria-hidden /> Locked voices</button>}
            {ended && <button className="btn" disabled={busy} onClick={() => run(() => retryShot(s.id, prompt === s.prompt ? undefined : prompt))}><ArrowClockwise size={16} aria-hidden /> Make it again</button>}
            {s.status === "waiting" && <button className="btn" disabled={busy} onClick={() => run(() => pauseShot(s.id, !s.paused))}>{s.paused ? <Play size={16} weight="fill" aria-hidden /> : <Pause size={16} weight="fill" aria-hidden />} {s.paused ? "Resume" : "Pause"}</button>}
            {!ended && <button className="btn" disabled={busy} onClick={() => run(() => stopShot(s.id))}><Stop size={16} weight="fill" aria-hidden /> Stop</button>}
          </div>
          {BUSY.includes(s.status) && <p className="text-xs text-mute">Stopping now does not refund a clip the service has already started.</p>}
        </div>
      </div>
    </dialog>
  );
}

function Cards({ gpus }: { gpus: Data["gpus"] }) {
  return (
    <section className="panel p-4" aria-label="Graphics cards">
      <h2 className="flex justify-between font-semibold">Graphics cards {gpus.balance !== null && <span className="num font-normal text-mute">{usd(gpus.balance)} left</span>}</h2>
      {!gpus.connected ? (
        <p className="mt-1.5 text-[0.8125rem] text-mute">Shows load and memory of rented servers. <Link href="/connections" className="text-soft underline underline-offset-2">Connect RunPod</Link> to see them. Muse and MiniMax run on their own cards, which nobody outside can see.</p>
      ) : gpus.error ? <p className="mt-1.5 text-[0.8125rem] text-warn">{gpus.error}</p> : !gpus.servers.length ? <p className="mt-1.5 text-[0.8125rem] text-mute">No server is rented now, so nothing is being charged.</p> : (
        <ul className="mt-3 space-y-4">{gpus.servers.map((s) => (
          <li key={s.id}>
            <p className="flex justify-between gap-3"><span className="truncate font-medium">{s.name}</span><span className="num shrink-0 text-mute">{usd(s.usdPerHour)}/h</span></p>
            <p className="text-xs text-mute">{s.status === "RUNNING" ? `On for ${s.minutes} min` : s.status.toLowerCase()}</p>
            {s.gpus.map((g) => (
              <div key={g.id} className="mt-2">
                <p className="mb-1.5 text-[0.8125rem] text-soft">{g.name}</p>
                <Line points={g.history} label={`${g.name} load, last 10 minutes`} />
                <Bar label="Load" value={g.util} /><Bar label="Memory" value={g.memory} />
              </div>
            ))}
          </li>
        ))}</ul>
      )}
    </section>
  );
}

function Bar({ label, value }: { label: string; value: number }) {
  return (
    <div className="mt-1.5 flex items-center gap-2 text-xs" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value}>
      <span className="w-12 text-mute">{label}</span><span className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10"><span className="block h-full rounded-full bg-accent" style={{ width: `${Math.min(100, value)}%` }} /></span><span className="num w-9 text-right">{Math.round(value)}%</span>
    </div>
  );
}

function Line({ points, label }: { points: number[]; label: string }) {
  if (points.length < 2) return null;
  const at = points.map((p, i) => `${(i / (points.length - 1)) * 100},${38 - (Math.min(100, p) / 100) * 36}`);
  return (
    <svg viewBox="0 0 100 40" preserveAspectRatio="none" role="img" aria-label={label} className="h-10 w-full"><title>{`${label}. Highest ${Math.round(Math.max(...points))}%, now ${Math.round(points.at(-1)!)}%`}</title>
      <polyline points={at.join(" ")} fill="none" stroke="var(--color-accent)" strokeWidth={2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function Days({ days }: { days: Data["days"] }) {
  const max = Math.max(...days.map((d) => d.usd));
  return (
    <section className="panel p-4" aria-label="Spending in the last 7 days">
      <h2 className="flex justify-between font-semibold">Last 7 days <span className="num font-normal text-mute">{usd(days.reduce((n, d) => n + d.usd, 0))}</span></h2>
      <ul className="mt-3 flex h-28 gap-1.5">
        {days.map((d, i) => {
          const name = new Date(`${d.day}T00:00:00Z`).toLocaleDateString("en", { weekday: "short", timeZone: "UTC" });
          return (
            <li key={d.day} tabIndex={0} aria-label={`${name}: ${usd(d.usd)}`} className="group relative flex flex-1 flex-col text-center text-xs text-mute">
              <span className="num pointer-events-none absolute inset-x-0 -top-1 z-10 mx-auto w-fit rounded bg-raised px-1 text-white opacity-0 group-hover:opacity-100 group-focus:opacity-100">{usd(d.usd)}</span>
              <span className="flex flex-1 items-end justify-center border-b border-line pt-4"><span className="w-full max-w-6 rounded-t bg-accent" style={{ height: max ? `${(d.usd / max) * 100}%` : 0 }} /></span>
              <span className={clsx("mt-1", i === 6 && "text-white")}>{name}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Models({ models }: { models: Data["models"] }) {
  return (
    <section className="panel p-4" aria-label="Models in the last 7 days">
      <h2 className="font-semibold">How the models did</h2>
      {!models.length ? <p className="mt-1.5 text-[0.8125rem] text-mute">Appears after the first real clip. Practice clips are not counted.</p> : (
        <table className="num mt-2 w-full text-left text-[0.8125rem]">
          <thead className="text-mute"><tr><th className="py-1 font-normal">Model</th><th className="font-normal">Good</th><th className="font-normal">Time</th><th className="text-right font-normal">Per good shot</th></tr></thead>
          <tbody>{models.map((m) => <tr key={m.model} className="border-t border-line"><td className="py-1.5 pr-2">{m.model}</td><td className="pr-2">{m.good}/{m.tries}</td><td className="pr-2">{m.seconds === null ? "" : time(m.seconds)}</td><td className="text-right">{m.good ? usd(m.usd / m.good) : ""}</td></tr>)}</tbody>
        </table>
      )}
    </section>
  );
}
