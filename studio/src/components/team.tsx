"use client";
import { ArrowsLeftRight, Check, FileArrowUp, PencilLine, Warning } from "@phosphor-icons/react";
import clsx from "clsx";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { importScripts, readSeason, startTeam, stopTeam, swapVersion } from "@/lib/actions";
import type { Reading, Readings, Version } from "@/lib/db/schema";
import { usd } from "@/lib/format";
import { READERS, scoreOf, TEAM_USD } from "@/lib/readings";
import { planImport, type Have, type Plan } from "@/lib/script-file";
import { Note, useAct } from "./ui";

export type Review = {
  state: "working" | "done" | "failed" | "stopped"; mode: "improve" | "read"; step: "write" | "read"; round: number; busy: boolean; note: string;
  first: Readings | null; best: { version: Version; readings: Readings; round: number } | null; using: "first" | "best"; back: boolean;
};
export type Brief = { state: Review["state"]; step: Review["step"]; round: number; busy: boolean; note: string; score: number | null; offer: boolean };

const doing = (r: Pick<Review, "busy" | "step" | "round" | "note">) => r.note || (!r.busy ? "In line" : r.step === "write" ? (r.round > 1 ? `Rewriting, version ${r.round + 1}` : "Writing") : `Three readers are reading version ${r.round}`);

/** Asks for news while the team works. */
function useWatch(on: boolean) {
  const router = useRouter();
  useEffect(() => {
    if (!on) return;
    const t = setInterval(() => router.refresh(), 4000);
    return () => clearInterval(t);
  }, [on, router]);
}

export function Score({ value }: { value: number | null }) {
  if (value === null) return null;
  return <span className={clsx("num font-semibold", value >= 8 ? "text-good" : value >= 6 ? "text-warn" : "text-bad")} title="Average of the three readers, out of 10">{value.toFixed(1)}</span>;
}

function Opinion({ name, about, reading, where = "Scene" }: { name: string; about?: string; reading: Reading; where?: string }) {
  return (
    <section className="py-3">
      <h3 className="flex items-baseline gap-2 font-medium">{name} <Score value={reading.score} />{about && <span className="text-[0.8125rem] font-normal text-mute">{about}</span>}</h3>
      {reading.verdict && <p className="mt-1 max-w-prose text-soft">{reading.verdict}</p>}
      {reading.notes.length > 0 && (
        <ul className="mt-2 space-y-2">
          {reading.notes.map((n, i) => (
            <li key={i} className="grid gap-x-3 sm:grid-cols-[5rem_1fr]">
              <span className={clsx("num", n.must ? "text-bad" : "text-mute")}>{n.scene ? `${where} ${n.scene}` : where === "Scene" ? "Episode" : "Season"}</span>
              <span><span className="text-white/90">{n.problem}</span>{n.fix && <span className="block text-soft">Suggestion: {n.fix}</span>}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Script({ version, names }: { version: Version; names: Record<string, string> }) {
  const tone = { action: "text-soft", dialogue: "text-white", performance: "text-acting", lighting: "text-light", camera: "text-camera" };
  return (
    <div className="max-h-[32rem] space-y-4 overflow-y-auto rounded-lg border border-line p-4">
      <p className="text-soft"><span className="text-mute">Hook</span> {version.hook}<br /><span className="text-mute">Ends on</span> {version.cliffhanger}</p>
      {version.scenes.map((s, i) => (
        <div key={i}>
          <h4 className="font-semibold">Scene {i + 1}{s.title && `, ${s.title}`} <span className="font-normal text-mute">{[s.locationId && names[s.locationId], s.time].filter(Boolean).join(", ")}</span></h4>
          <ul className="mt-1 space-y-1">{s.lines.map((l, j) => <li key={j} className={clsx(tone[l.kind], l.kind === "dialogue" && "pl-6 sm:pl-16")}>{l.characterId && <b className="mr-2 text-xs uppercase tracking-wide text-white/80">{names[l.characterId]}</b>}{l.text}</li>)}</ul>
        </div>
      ))}
    </div>
  );
}

const off = (connected: boolean, paidOn: boolean) =>
  !connected ? <>Waits for your DeepSeek key. <Link href="/connections" className="underline underline-offset-2">Open Connections</Link></> : !paidOn ? <>Paid services are off. <Link href="/costs" className="underline underline-offset-2">Open Costs</Link></> : null;

export function EpisodeTeam({ episodeId, review, written, connected, paidOn, names }: { episodeId: string; review: Review | null; written: boolean; connected: boolean; paidOn: boolean; names: Record<string, string> }) {
  const { busy, run, note } = useAct();
  const working = review?.state === "working";
  useWatch(working);
  const offer = review?.state === "done" && review.mode === "improve" && review.using === "first" && review.best;
  const shown = (review?.using === "best" ? review.best?.readings : review?.first) ?? review?.best?.readings;
  const locked = off(connected, paidOn);
  return (
    <section className="panel mt-4 p-4" aria-label="Writing team">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h2 className="font-semibold">Writing team</h2>
        {!working && <Score value={scoreOf(shown)} />}
        {offer && <span className="flex items-center gap-1.5 text-soft">New version <Score value={scoreOf(review.best!.readings)} /></span>}
        {working && <span role="status" className="text-soft">{doing(review)}</span>}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Note note={note} />
          {working ? <button className="btn" disabled={busy} onClick={() => run(() => stopTeam([episodeId]))}>Stop</button> : (
            <>
              {review?.back && <button className="btn" disabled={busy} onClick={() => run(() => swapVersion([episodeId]))}><ArrowsLeftRight size={16} aria-hidden /> Go back to the earlier version</button>}
              {written && <button className="btn" disabled={busy || Boolean(locked)} onClick={() => run(() => startTeam([episodeId], "read"))}>Only score it, about {usd(TEAM_USD.read)}</button>}
              <button className={clsx("btn", !offer && "btn-main")} disabled={busy || Boolean(locked)} onClick={() => run(() => startTeam([episodeId], "improve"))}><PencilLine size={16} aria-hidden /> {written ? "Improve the script" : "Write the script"}, about {usd(TEAM_USD.improve)}</button>
            </>
          )}
        </div>
      </div>
      {!working && locked && <p className="mt-2 text-[0.8125rem] text-warn">{locked}</p>}
      {review?.state === "failed" && <p className="mt-2 text-bad">{review.note}</p>}
      {!review && <p className="mt-2 max-w-prose text-soft">A writer, a twist checker, a continuity checker and a tough critic work on the script. The writer rewrites up to twice, and the best version is kept. {written && "Your script stays until you accept a new one."}</p>}
      {offer && (
        <div className="mt-4">
          <Script version={review.best!.version} names={names} />
          <button className="btn btn-main mt-3" disabled={busy} onClick={() => run(() => swapVersion([episodeId]))}><Check size={16} aria-hidden /> Use the new version</button>
        </div>
      )}
      {!working && shown && (
        <details className="mt-3 border-t border-line pt-3"><summary className="font-medium">What the readers say{offer ? " about the script you have now" : ""}</summary>
          <div className="divide-y divide-line">{READERS.map((r) => shown[r.id] && <Opinion key={r.id} name={r.name} about={r.about} reading={shown[r.id]!} />)}</div>
        </details>
      )}
    </section>
  );
}

type Ep = { id: string; number: number; scenes: number; review: Brief | null };

export function SeasonTeam({ seasonId, episodes, reading, connected, paidOn }: { seasonId: string; episodes: Ep[]; reading: (Reading & { at: string }) | null; connected: boolean; paidOn: boolean }) {
  const { busy, run, note } = useAct();
  const [mode, setMode] = useState<"improve" | "read">("improve");
  const [from, setFrom] = useState(episodes[0]?.number ?? 1);
  const [to, setTo] = useState(Math.min((episodes[0]?.number ?? 1) + 4, episodes.at(-1)?.number ?? 1));
  const working = episodes.filter((e) => e.review?.state === "working");
  const offers = episodes.filter((e) => e.review?.offer);
  const failed = episodes.filter((e) => e.review?.state === "failed");
  useWatch(working.length > 0);
  const chosen = episodes.filter((e) => e.number >= from && e.number <= to && e.review?.state !== "working" && (mode === "improve" || e.scenes > 0));
  const locked = off(connected, paidOn);
  const now = working[0];
  return (
    <details className="panel mt-3 p-4" open={working.length > 0 || offers.length > 0 || undefined}>
      <summary><span className="font-semibold">Writing team</span> <span className="text-soft">{working.length ? `working on ${working.length} ${working.length === 1 ? "episode" : "episodes"}` : "writer, twist checker, continuity checker and tough critic"}</span></summary>
      {locked && <p className="mt-3 text-[0.8125rem] text-warn">{locked}</p>}
      <form className="mt-4 flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); run(() => startTeam(chosen.map((x) => x.id), mode)); }}>
        <label><span className="label">What to do</span><select className="field w-auto" value={mode} onChange={(e) => setMode(e.target.value as typeof mode)}><option value="improve">Write and improve</option><option value="read">Only read and score</option></select></label>
        <label><span className="label">From episode</span><input type="number" min={1} max={200} className="field num w-24" value={from} onChange={(e) => setFrom(Number(e.target.value))} /></label>
        <label><span className="label">To episode</span><input type="number" min={1} max={200} className="field num w-24" value={to} onChange={(e) => setTo(Number(e.target.value))} /></label>
        <button className="btn btn-main" disabled={busy || !chosen.length || Boolean(locked)}>Start {chosen.length} {chosen.length === 1 ? "episode" : "episodes"}, about {usd(chosen.length * TEAM_USD[mode])}</button>
        <Note note={note} />
      </form>
      {now && (
        <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-line pt-3">
          <p role="status" className="text-soft"><span className="num font-medium text-white">Episode {now.number}</span> {doing(now.review!)}. {working.length > 1 && `${working.length - 1} more after it.`}</p>
          <button className="btn ml-auto" disabled={busy} onClick={() => run(() => stopTeam(working.map((e) => e.id)))}>Stop all</button>
        </div>
      )}
      {failed.length > 0 && <p className="mt-3 flex items-center gap-2 text-bad"><Warning size={16} aria-hidden /> Not finished: episode {failed.map((e) => e.number).join(", ")}</p>}
      {offers.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-line pt-3">
          <p>New versions are ready for episode {offers.map((e, i) => <span key={e.id}>{i > 0 && ", "}<Link href={`/episodes/${e.id}`} className="num underline underline-offset-2">{e.number}</Link></span>)}</p>
          <button className="btn ml-auto" disabled={busy} onClick={() => run(() => swapVersion(offers.map((e) => e.id)))}><Check size={16} aria-hidden /> Use all of them</button>
        </div>
      )}
      <div className="mt-4 border-t border-line pt-3">
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-soft">One look at the whole season: where it sags, which twists repeat, what is never answered.</p>
          <button className="btn ml-auto" disabled={busy || Boolean(locked) || episodes.length < 2} onClick={() => run(() => readSeason(seasonId))}>{busy ? "Working, up to 5 minutes" : `Check the season plan, about ${usd(TEAM_USD.season)}`}</button>
        </div>
        {reading && <Opinion name="Season plan" reading={reading} where="From" />}
      </div>
    </details>
  );
}

const list = (n: number[]) => {
  const runs: string[] = [];
  for (let i = 0; i < n.length; i++) { const a = n[i]; while (n[i + 1] === n[i] + 1) i++; runs.push(a === n[i] ? `${a}` : `${a} to ${n[i]}`); }
  return runs.join(", ");
};

export function ImportScripts({ seriesId, have, season, children }: { seriesId: string; have: Have; season: number; children: React.ReactNode }) {
  const { busy, run, note, setNote } = useAct();
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [found, setFound] = useState<{ files: string[]; plan: Plan } | null>(null);
  const [replace, setReplace] = useState(false);
  const pick = async (chosen: FileList | null) => {
    if (!chosen?.length) return;
    setNote(null);
    setFound(null);
    setReplace(false);
    try {
      const files = await Promise.all([...chosen].map((f) => f.text()));
      setFound({ files, plan: planImport(files, have) });
    } catch (e) {
      setNote({ ok: false, text: e instanceof Error ? e.message : "The file could not be read" });
    }
    if (input.current) input.current.value = "";
  };
  const p = found?.plan;
  const n = p ? p.fresh.length + (replace ? p.taken.length : 0) : 0;
  return (
    <>
      <input ref={input} type="file" accept=".json,application/json" multiple hidden onChange={(e) => pick(e.target.files)} />
      <div className="ml-auto flex flex-wrap items-center gap-2">
        {!p && <Note note={note} />}
        <button type="button" className="btn" disabled={busy} onClick={() => input.current?.click()}><FileArrowUp size={16} aria-hidden /> Load scripts</button>
        {children}
      </div>
      {p && (
        <div className="panel w-full p-4">
          <h3 className="font-semibold">Load {p.file.episodes.length} {p.file.episodes.length === 1 ? "episode" : "episodes"} into season {p.file.season}{p.file.season !== season && <span className="text-warn">, not the one you are looking at</span>}</h3>
          <ul className="mt-2 space-y-1 text-soft">
            {p.fresh.length > 0 && <li>Goes in: episode {list(p.fresh)}</li>}
            {p.taken.length > 0 && <li><label className="flex items-center gap-2"><input type="checkbox" className="size-4 accent-white" checked={replace} onChange={(e) => setReplace(e.target.checked)} /> Also replace the scripts of episode {list(p.taken)}. You can go back on each episode.</label></li>}
            {p.renames.length > 0 && <li>Renamed: {p.renames.map((r) => `${r.from} becomes ${r.to}`).join(", ")}. The season story may still use the old name.</li>}
            {p.addPeople.length > 0 && <li>New characters: {p.addPeople.map((x) => x.name).join(", ")}</li>}
            {p.addPlaces.length > 0 && <li>New locations: {p.addPlaces.map((x) => x.name).join(", ")}</li>}
          </ul>
          <div className="mt-3 flex items-center gap-2">
            <button type="button" className="btn btn-main" disabled={busy || !n} onClick={() => run(() => importScripts(seriesId, JSON.stringify(found!.files), replace), () => { setFound(null); if (p.file.season !== season) router.push(`/series/${seriesId}?season=${p.file.season}`); })}>{busy ? "Loading" : `Load ${n}`}</button>
            <button type="button" className="btn btn-quiet" onClick={() => setFound(null)}>Cancel</button>
            <Note note={note} />
          </div>
        </div>
      )}
    </>
  );
}
