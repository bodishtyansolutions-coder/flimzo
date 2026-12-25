"use client";
import { ArrowDown, ArrowUp, FilmSlate, Plus, Scissors, X } from "@phosphor-icons/react";
import clsx from "clsx";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { addScene, deleteEpisode, deleteScene, produceScene, saveEpisode, saveScene } from "@/lib/actions";
import type { LineKind, ScriptLine } from "@/lib/db/schema";
import { mergeDirection, TEMPOS, type Direction } from "@/lib/direction";
import { getModel, isFree, MODELS, priceOf } from "@/lib/models";
import { OPENING_SECONDS, suitsBlender, type Recipe } from "@/lib/recipe";
import { cutScene, earlierShots, pictureCount, roomForEarlier } from "@/lib/prompt";
import { checkScript } from "@/lib/script-check";
import { usd } from "@/lib/format";
import { LookBar } from "./look";
import { EpisodeTeam, type Review } from "./team";
import { Field, Note, Sure, useAct } from "./ui";

type Look = { id: string; name: string; type: "character" | "location"; locked: boolean; recipe: Partial<Recipe> | null; kinds: string[] };
type Scene = { id: string; number: number; title: string; locationId: string | null; time: string; lines: ScriptLine[]; direction: Direction; sent: { shots: number; done: number } | null };
type Episode = { id: string; number: number; title: string; hook: string; outline: string; cliffhanger: string; cast: string[] };

const KINDS: { id: LineKind; label: string; tone: string; mark: string; hint: string }[] = [
  { id: "action", label: "Action", tone: "text-soft", mark: "", hint: "What we see" },
  { id: "dialogue", label: "Dialogue", tone: "text-white", mark: "", hint: "What they say" },
  { id: "performance", label: "Performance", tone: "text-acting", mark: "bg-acting/15 text-acting", hint: "How they act: voice low, eyes on the ring" },
  { id: "lighting", label: "Lighting", tone: "text-light", mark: "bg-light/15 text-light", hint: "One candle from the left, the rest dark" },
  { id: "camera", label: "Camera", tone: "text-camera", mark: "bg-camera/15 text-camera", hint: "Close-up, slow push in. Starts a new shot." },
];
const TIMES = ["Dawn", "Morning", "Day", "Dusk", "Night"];

export function EpisodeEditor({ episode, scenes, assets, connected, paidOn, back, look, review, swappedAt }: { review: Review | null; swappedAt: number; look: Direction; episode: Episode; scenes: Scene[]; assets: Look[]; connected: string[]; paidOn: boolean; back: string }) {
  const { busy, run, note } = useAct();
  const router = useRouter();
  const people = assets.filter((a) => a.type === "character");
  const words = scenes.flatMap((s) => s.lines).filter((l) => l.kind === "dialogue").reduce((n, l) => n + l.text.split(/\s+/).filter(Boolean).length, 0);
  const filming = scenes.some((s) => s.sent && s.sent.done < s.sent.shots);
  useEffect(() => {
    if (!filming) return;
    const t = setInterval(() => router.refresh(), 5000);
    return () => clearInterval(t);
  }, [filming, router]);
  const notes = checkScript(episode, scenes, scenes.map((s) => cutScene(s.lines, people, getModel("muse-video-2"), s.time, TEMPOS.find((t) => t.id === mergeDirection(look, s.direction).tempo)?.cap)));
  const filmed = scenes.reduce((n, s) => n + (s.sent?.done ?? 0), 0);
  return (
    <div className="max-w-5xl">
      <header className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="text-2xl font-semibold tracking-tight"><span className="num text-mute">{episode.number}.</span> {episode.title}</h1>
        <div className="ml-auto flex items-center gap-2"><Link href={`/episodes/${episode.id}/edit`} className={clsx("btn", filmed > 0 && "btn-main")}><Scissors size={16} aria-hidden /> Edit the episode</Link><Sure disabled={busy} onSure={() => run(() => deleteEpisode(episode.id), () => router.push(back))}>Delete episode</Sure></div>
      </header>
      <details className="panel mt-4 p-4" open={!scenes.length}><summary className="font-semibold">Outline and cast</summary><Outline key={swappedAt} episode={episode} people={people} /></details>

      <EpisodeTeam episodeId={episode.id} review={review} written={scenes.length > 0} connected={connected.includes("deepseek")} paidOn={paidOn} names={Object.fromEntries(assets.map((a) => [a.id, a.name]))} />

      <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2">
        <h2 className="text-lg font-semibold">Script</h2>
        <ul className="flex gap-3 text-[0.8125rem]" aria-label="Marks">{KINDS.filter((k) => k.mark).map((k) => <li key={k.id} className={clsx("rounded px-1.5 py-0.5", k.mark)}>{k.label}</li>)}</ul>
        {words > 0 && <p className="num ml-auto text-[0.8125rem] text-mute">{words} spoken words, about {Math.round(words / 2.4)} s of talking</p>}
      </div>
      {notes.length > 0 && (
        <details className="panel mt-3 px-4 py-3">
          <summary className="font-medium">Script check: <span className="num text-warn">{notes.length} {notes.length === 1 ? "thing" : "things"} to look at</span></summary>
          <ul className="mt-3 space-y-1.5">{notes.map((n, i) => <li key={i} className="flex gap-3"><span className={clsx("num w-16 shrink-0", n.level === "fix" ? "text-bad" : "text-mute")}>{n.scene ? `Scene ${n.scene}` : "Episode"}</span><span className="text-soft">{n.text}</span></li>)}</ul>
        </details>
      )}
      {scenes.map((s) => <SceneEditor key={`${s.id}-${swappedAt}`} look={look} scene={s} assets={assets} connected={connected} paidOn={paidOn} />)}
      {!scenes.length && <p className="panel mt-3 px-5 py-10 text-center text-soft">No scenes yet.</p>}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button className="btn" disabled={busy} onClick={() => run(() => addScene(episode.id))}><Plus size={16} aria-hidden /> Scene</button>
        <Note note={note} />
      </div>
    </div>
  );
}

function Outline({ episode, people }: { episode: Episode; people: Look[] }) {
  const [v, setV] = useState({ title: episode.title, hook: episode.hook, outline: episode.outline, cliffhanger: episode.cliffhanger, cast: episode.cast });
  const { busy, run, note } = useAct();
  const set = (k: "title" | "hook" | "outline" | "cliffhanger") => (x: string) => setV((o) => ({ ...o, [k]: x }));
  return (
    <form className="mt-4 grid gap-4 lg:grid-cols-2" onSubmit={(e) => { e.preventDefault(); run(() => saveEpisode(episode.id, v), undefined, "Saved"); }}>
      <div className="space-y-4"><Field label="Title" value={v.title} onChange={set("title")} /><Field label="Hook, the first 3 seconds" value={v.hook} onChange={set("hook")} rows={2} /><Field label="Cliffhanger" value={v.cliffhanger} onChange={set("cliffhanger")} rows={2} /></div>
      <Field label="What happens" value={v.outline} onChange={set("outline")} rows={8} />
      <fieldset className="lg:col-span-2"><legend className="label">Who appears</legend><div className="flex flex-wrap gap-1.5">{people.map((p) => { const on = v.cast.includes(p.id); return <button type="button" key={p.id} aria-pressed={on} onClick={() => setV((o) => ({ ...o, cast: on ? o.cast.filter((x) => x !== p.id) : [...o.cast, p.id] }))} className={clsx("btn", on && "!bg-white !text-black")}>{p.name}</button>; })}</div></fieldset>
      <div className="flex items-center gap-3"><button className="btn btn-main" disabled={busy}>Save</button><Note note={note} /></div>
    </form>
  );
}

function SceneEditor({ scene, assets, connected, paidOn, look }: { look: Direction; scene: Scene; assets: Look[]; connected: string[]; paidOn: boolean }) {
  const people = assets.filter((a) => a.type === "character");
  const places = assets.filter((a) => a.type === "location");
  const usable = MODELS.filter((m) => m.id !== "blender" && (m.provider === "practice" || connected.includes(m.provider)));
  const [useBlender, setUseBlender] = useState(connected.includes("blender"));
  const [opening, setOpening] = useState(false);
  const keys = useRef(scene.lines.length);
  const [v, setV] = useState({ title: scene.title, locationId: scene.locationId, time: scene.time, direction: scene.direction, lines: scene.lines.map((l, i) => ({ ...l, key: i })) });
  const [remember, setRemember] = useState(true);
  const [modelId, setModel] = useState(usable.find((m) => !isFree(m))?.id ?? "practice");
  const [saved, setSaved] = useState<"saved" | "saving" | string>("saved");
  const version = useRef(0);
  const { busy, run, note } = useAct();
  const clean = () => ({ ...v, lines: v.lines.map(({ kind, text, characterId }) => ({ kind, text, ...(characterId ? { characterId } : {}) })) });

  // saves by itself shortly after the last change
  useEffect(() => {
    if (!version.current) return;
    const mine = version.current;
    const t = setTimeout(async () => {
      const r = await saveScene(scene.id, clean()).catch(() => ({ ok: false as const, error: "Not saved. Check the connection." }));
      if (mine === version.current) setSaved(r.ok ? "saved" : r.error);
    }, 700);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v]);
  const change = (next: Partial<typeof v> | ((o: typeof v) => typeof v)) => {
    version.current++;
    setSaved("saving");
    setV((o) => (typeof next === "function" ? next(o) : { ...o, ...next }));
  };
  const setLine = (i: number, set: Partial<ScriptLine>) => change((o) => ({ ...o, lines: o.lines.map((l, j) => (j === i ? { ...l, ...set } : l)) }));
  const move = (i: number, by: number) => change((o) => { const lines = [...o.lines]; [lines[i], lines[i + by]] = [lines[i + by], lines[i]]; return { ...o, lines }; });
  const add = (kind: LineKind) => change((o) => ({ ...o, lines: [...o.lines, { kind, text: "", key: keys.current++ }] }));

  const model = MODELS.find((m) => m.id === modelId)!;
  const shots = cutScene(v.lines, people, model, v.time, TEMPOS.find((t) => t.id === mergeDirection(look, v.direction).tempo)?.cap);
  const place = places.find((p) => p.id === v.locationId) ?? null;
  const fits = shots.map((s) => suitsBlender(s, place, mergeDirection(look, v.direction)) !== null);
  const inBlender = connected.includes("blender") ? fits.filter(Boolean).length : 0;
  const inScene = assets.filter((a) => a.id === v.locationId || shots.some((s) => s.characterIds.includes(a.id)));
  const open = inScene.filter((a) => !a.locked);
  const plan = shots.map((s, i) => ({ number: i + 1, prompt: s.prompt, assetIds: [...s.characterIds, ...(v.locationId ? [v.locationId] : [])] }));
  const total = shots.reduce((n, s, i) => {
    if (useBlender && fits[i]) return n;
    const looks = assets.filter((a) => plan[i].assetIds.includes(a.id));
    const matched = remember ? Math.min(earlierShots(plan, plan[i]).length, roomForEarlier(model.maxPictures, 0, looks.length)) : 0;
    return n + priceOf(model, s.seconds, matched + pictureCount(looks, model.maxPictures - matched));
  }, 0);
  const opens = opening && connected.includes("blender") && Boolean(place?.recipe);
  const seconds = shots.reduce((n, s) => n + s.seconds, 0) + (opens ? OPENING_SECONDS : 0);
  const count = shots.length + (opens ? 1 : 0);

  return (
    <section className="panel mt-4" aria-label={`Scene ${scene.number}`}>
      <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">
        <span className="num px-1 font-semibold">Scene {scene.number}</span>
        <input aria-label="Scene title" placeholder="Title" className="field min-w-0 flex-1 basis-40" value={v.title} onChange={(e) => change({ title: e.target.value })} />
        <select aria-label="Location" className="field w-auto max-w-52" value={v.locationId ?? ""} onChange={(e) => change({ locationId: e.target.value || null })}><option value="">No location</option>{places.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
        <select aria-label="Time of day" className="field w-auto" value={v.time} onChange={(e) => change({ time: e.target.value })}>{[...new Set([...TIMES, v.time])].map((t) => <option key={t}>{t}</option>)}</select>
        <Sure disabled={busy} onSure={() => run(() => deleteScene(scene.id))}>Delete</Sure>
      </div>
      <div className="border-b border-line p-3"><LookBar scope="scene" value={v.direction} from={{ name: "Series", direction: look }} onChange={(direction) => change({ direction })} /></div>
      <ol className="space-y-1.5 px-3 py-4 sm:px-5">
        {v.lines.map((l, i) => {
          const k = KINDS.find((x) => x.id === l.kind)!;
          const speaks = l.kind === "dialogue" || l.kind === "performance";
          return (
            <li key={l.key} className="group grid items-start gap-x-3 sm:grid-cols-[8rem_1fr_auto]">
              <span className="flex flex-wrap gap-1">
                <select aria-label="Kind of line" className={clsx("h-9 rounded-md bg-transparent text-[0.8125rem] font-medium hover:bg-white/5 [&>option]:bg-raised [&>option]:text-white", k.tone)} value={l.kind} onChange={(e) => setLine(i, { kind: e.target.value as LineKind })}>{KINDS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select>
              </span>
              <span className={clsx("block min-w-0", l.kind === "dialogue" && "sm:mx-auto sm:w-4/5")}>
                {speaks && <select aria-label="Who" className="mb-0.5 h-7 rounded-md bg-transparent text-[0.8125rem] font-semibold uppercase tracking-wide hover:bg-white/5 [&>option]:bg-raised" value={l.characterId ?? ""} onChange={(e) => setLine(i, { characterId: e.target.value || undefined })}><option value="">Who?</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>}
                <textarea aria-label={k.label} rows={1} maxLength={1000} placeholder={k.hint} value={l.text} onChange={(e) => setLine(i, { text: e.target.value })} className={clsx("block w-full resize-none rounded-md px-2 py-1.5 leading-relaxed outline-none [field-sizing:content] placeholder:text-white/35 focus:ring-1 focus:ring-white/25", k.mark || "bg-transparent hover:bg-white/[0.04]", l.kind === "dialogue" && "text-base")} />
              </span>
              <span className="flex justify-end sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
                <button className="grid size-9 place-items-center rounded-md text-mute hover:text-white disabled:opacity-30" disabled={!i} onClick={() => move(i, -1)} aria-label="Move up"><ArrowUp size={15} /></button>
                <button className="grid size-9 place-items-center rounded-md text-mute hover:text-white disabled:opacity-30" disabled={i === v.lines.length - 1} onClick={() => move(i, 1)} aria-label="Move down"><ArrowDown size={15} /></button>
                <button className="grid size-9 place-items-center rounded-md text-mute hover:text-white" onClick={() => change((o) => ({ ...o, lines: o.lines.filter((_, j) => j !== i) }))} aria-label="Delete line"><X size={15} /></button>
              </span>
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap items-center gap-1 px-3 pb-3 sm:px-5">
        {KINDS.map((k) => <button key={k.id} className={clsx("btn btn-quiet", k.tone)} onClick={() => add(k.id)}><Plus size={14} aria-hidden /> {k.label}</button>)}
        <span role="status" className={clsx("ml-auto text-xs", saved === "saved" || saved === "saving" ? "text-mute" : "text-bad")}>{saved === "saved" ? "Saved" : saved === "saving" ? "Saving" : saved}</span>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-line p-3 sm:px-5">
        <p className="num text-soft">{count} {count === 1 ? "shot" : "shots"}, {seconds} s, <span className="font-semibold text-white">{model.usdPerSecond ? `about ${usd(total)}` : "free"}</span></p>
        <select aria-label="Model" className="field w-auto" value={modelId} onChange={(e) => setModel(e.target.value)}>{usable.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
        {shots.length > 1 && <label className="flex h-10 cursor-pointer items-center gap-2 text-soft" title="Each shot sees pictures of the earlier ones, so the room, clothes and positions stay the same. Shots are made one after another."><input type="checkbox" className="size-4 accent-white" checked={remember} onChange={(e) => setRemember(e.target.checked)} />Match earlier shots</label>}
        {connected.includes("blender") && place?.recipe && <label className="flex h-10 cursor-pointer items-center gap-2 text-soft" title="Two seconds of the place from Blender before anybody speaks. The next shot is matched to it. Better not in the first scene, where the hook must come first."><input type="checkbox" className="size-4 accent-white" checked={opening} onChange={(e) => setOpening(e.target.checked)} />Opening view, free</label>}
        {inBlender > 0 && <label className="flex h-10 cursor-pointer items-center gap-2 text-soft" title="Shots of a place, the weather or an effect, with nobody in them. Free, on this computer."><input type="checkbox" className="size-4 accent-white" checked={useBlender} onChange={(e) => setUseBlender(e.target.checked)} />{inBlender} in Blender, free</label>}
        <div className="ml-auto flex flex-wrap items-center gap-3">
          <Note note={note} />
          {scene.sent && <Link href="/" className="text-soft underline underline-offset-2">Sent before: {scene.sent.done} of {scene.sent.shots} shots done</Link>}
          <button className="btn btn-main" disabled={busy || !shots.length || open.length > 0} onClick={() => run(async () => { const r = await saveScene(scene.id, clean()); return r.ok ? produceScene(scene.id, modelId, remember, useBlender, opens) : r; })}><FilmSlate size={16} weight="fill" aria-hidden /> {scene.sent ? "Send again" : "Send to production"}</button>
        </div>
        {open.length > 0 && <p className="w-full text-[0.8125rem] text-warn">Lock first: {open.map((a, i) => <span key={a.id}>{i > 0 && ", "}<Link href={`/assets/${a.id}`} className="underline underline-offset-2">{a.name}</Link></span>)}</p>}
        {total > 0 && !paidOn && <p className="w-full text-[0.8125rem] text-warn">Paid services are off, so the shots will wait. <Link href="/costs" className="underline underline-offset-2">Open Costs</Link></p>}
      </div>
    </section>
  );
}
