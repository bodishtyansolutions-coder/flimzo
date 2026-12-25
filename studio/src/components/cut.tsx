"use client";
import { ArrowLeft, ArrowRight, DownloadSimple, FilmReel, MusicNotes, Pause, Play, Plus, Scissors, Trash, X } from "@phosphor-icons/react";
import clsx from "clsx";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { assembleCut, clipOf, makeEpisode, makeSounds, placeSounds, saveCut, saveLanguages, saveSite, sendToSite, sharpenClips, timeSubtitles, translateSubtitles } from "@/lib/actions";
import { checkCut, cues, FPS, frame, lengthOf, onBeat, overlap, round, SIZE, tighten, timeline, type Cut, type CutClip, type Finding, type Join, type Sound, type SubStyle } from "@/lib/cut";
import type { LibraryClip } from "@/lib/library";
import { usd } from "@/lib/format";
import { languageName } from "@/lib/languages";
import type { WorkRow } from "@/lib/work";
import { WorkList } from "./sounds";
import { Note, useAct } from "./ui";

export type Extras = {
  connected: string[];
  sound: { ready: number; total: number; making: number; missing: string[]; usd: number };
  sharp: { open: { takeId: string; name: string }[]; usd: number; done: number };
  languages: { lang: string; name: string; ready: boolean }[];
  site: { seasonId: string; series: string; sent: { at: string; review: string; languages: string[]; current: boolean } | null };
  work: WorkRow[];
};

type Finished = { url: string; at: string; seconds: number; loudness: number | null; findings: Finding[] };
type Job = { state: "idle" | "working" | "failed"; progress: number; note: string };
const media = (key: string) => `/api/media/${key}`;
const clock = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}.${Math.floor((t % 1) * 10)}`;
const JOINS: { id: Join; name: string }[] = [{ id: "cut", name: "Cut" }, { id: "fade", name: "Dissolve" }, { id: "black", name: "Through black" }];
const SUBS: { id: SubStyle; name: string }[] = [{ id: "clean", name: "Clean" }, { id: "strong", name: "Strong" }, { id: "boxed", name: "Boxed" }, { id: "off", name: "Off" }];
const newKey = () => `k${crypto.randomUUID().replace(/-/g, "").slice(0, 18)}`;

export function CutRoom({ episode, start, job, finished, library, local, extras }: { extras: Extras; episode: { id: string; number: number; title: string }; start: Cut; job: Job; finished: Finished | null; library: LibraryClip[]; local: boolean }) {
  const router = useRouter();
  const { busy, run, note, setNote } = useAct();
  const [cut, setCut] = useState(start);
  const [past, setPast] = useState<Cut[]>([]);
  const [picked, pick] = useState<string | null>(start.clips[0]?.key ?? null);
  const [adding, setAdding] = useState(false);
  const [saved, setSaved] = useState("Saved");
  const version = useRef(0);
  const player = usePlayer(cut);
  const { starts, total } = useMemo(() => timeline(cut.clips), [cut.clips]);
  const working = job.state === "working";

  // an upload can finish after other edits, so a change always starts from the newest version
  const latest = useRef(cut);
  useEffect(() => void (latest.current = cut), [cut]);
  const change = (next: Partial<Cut> | ((c: Cut) => Partial<Cut>), undo = true) => {
    const from = latest.current;
    version.current++;
    setSaved("Saving");
    if (undo) setPast((p) => [...p.slice(-40), from]);
    latest.current = { ...from, ...(typeof next === "function" ? next(from) : next) };
    setCut(latest.current);
  };
  const setClip = (key: string, set: Partial<CutClip>, undo = true) => change({ clips: cut.clips.map((c) => (c.key === key ? { ...c, ...set } : c)) }, undo);
  const setSound = (key: string, set: Partial<Sound>) => change({ sounds: cut.sounds.map((s) => (s.key === key ? { ...s, ...set } : s)) });
  const undo = () => {
    const before = past.at(-1);
    if (!before) return;
    version.current++;
    setSaved("Saving");
    setPast(past.slice(0, -1));
    setCut(before);
  };

  // saves by itself shortly after the last change
  useEffect(() => {
    if (!version.current) return;
    const mine = version.current;
    const t = setTimeout(async () => {
      const r = await saveCut(episode.id, cut).catch(() => ({ ok: false as const, error: "Not saved. Check the connection." }));
      if (mine === version.current) setSaved(r.ok ? "Saved" : r.error);
    }, 700);
    return () => clearTimeout(t);
  }, [cut, episode.id]);
  useEffect(() => {
    if (!working) return;
    const t = setInterval(() => router.refresh(), 2000);
    return () => clearInterval(t);
  }, [working, router]);

  const i = cut.clips.findIndex((c) => c.key === picked);
  const clip = cut.clips[i];
  const here = player.time - (starts[i] ?? 0);
  // splitting works on the clip under the playhead, whichever one is chosen
  const under = cut.clips[player.index];
  const into = player.time - (starts[player.index] ?? 0);
  const canSplit = Boolean(under) && into > 0.25 && into < lengthOf(under) - 0.25;
  const split = () => {
    const at = frame(under.in + into);
    const second = { ...under, key: newKey(), in: at, join: "cut" as const };
    change({ clips: cut.clips.flatMap((c) => (c.key === under.key ? [{ ...c, out: at }, second] : [c])) });
    pick(second.key);
  };
  const move = (by: number) => {
    const clips = [...cut.clips];
    [clips[i], clips[i + by]] = [clips[i + by], clips[i]];
    change({ clips });
  };
  const collect = () => run(() => assembleCut(episode.id), (r) => { change({ clips: r.clips!, ratio: r.ratio! }); pick(r.clips![0].key); player.seek(0); });
  const findings = checkCut(cut);
  const { connected } = extras;
  const arrange = () => run(() => placeSounds(episode.id, { clips: latest.current.clips }), (r) => change((c) => ({ sounds: [...c.sounds.filter((s) => !s.key.startsWith("auto-")), ...r.sounds!] })));
  const music = cut.sounds.find((s) => s.beats.length > 4);

  const upload = (file: File) =>
    run(async () => {
      const r = await fetch(`/api/upload?sound=${encodeURIComponent(file.name)}`, { method: "PUT", body: file });
      const body = (await r.json()) as { sound?: Sound; error?: string };
      if (!body.sound) return { ok: false, error: body.error ?? "The upload failed" };
      // an effect lands where the playhead is, music at the start
      const sound = { ...body.sound, at: body.sound.length > 20 ? 0 : round(player.time) };
      change((c) => ({ sounds: [...c.sounds, sound] }));
      return { ok: true };
    });

  return (
    <div>
      <header className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="text-2xl font-semibold tracking-tight"><span className="num text-mute">{episode.number}.</span> {episode.title}</h1>
        <span role="status" className={clsx("text-xs", saved === "Saved" || saved === "Saving" ? "text-mute" : "text-bad")}>{saved}</span>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <button className="btn btn-quiet" disabled={!past.length} onClick={undo}>Undo</button>
          <button className="btn btn-main" disabled={busy || working || !cut.clips.length} onClick={() => run(() => makeEpisode(episode.id, cut))}><FilmReel size={16} weight="fill" aria-hidden /> {working ? `Making it, ${job.progress}%` : finished ? "Make it again" : "Make the episode"}</button>
        </div>
      </header>
      {working && <div className="mt-3 h-1 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuenow={job.progress} aria-valuemin={0} aria-valuemax={100} aria-label="Making the episode"><div className="h-full bg-accent transition-[width]" style={{ width: `${Math.max(2, job.progress)}%` }} /></div>}
      {job.state === "failed" && <p className="mt-3 text-bad">{job.note}</p>}

      {!cut.clips.length ? (
        <div className="panel mt-5 px-6 py-14 text-center">
          <p className="text-lg font-semibold">Put the finished shots together</p>
          <p className="mx-auto mt-1 max-w-md text-soft">The newest finished shots of every scene, in the order of the script, with subtitles from the dialogue.</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2"><button className="btn btn-main" disabled={busy} onClick={collect}>{busy ? "Reading the clips" : "Put it together"}</button><button className="btn" onClick={() => setAdding(true)}><Plus size={16} aria-hidden /> Choose clips myself</button></div>
          <div className="mt-3"><Note note={note} /></div>
        </div>
      ) : (
        <>
          <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,19rem)_minmax(0,1fr)]">
            <Screen cut={cut} player={player} total={total} />
            <div className="min-w-0 space-y-4">
              {clip && (
                <section className="panel p-4" aria-label="Chosen clip">
                  <div className="flex flex-wrap items-center gap-1">
                    <h2 className="mr-auto font-semibold">{clip.name}</h2>
                    <button className="btn btn-quiet" disabled={!i} onClick={() => move(-1)} aria-label="Move earlier"><ArrowLeft size={16} /></button>
                    <button className="btn btn-quiet" disabled={i === cut.clips.length - 1} onClick={() => move(1)} aria-label="Move later"><ArrowRight size={16} /></button>
                    <button className="btn btn-quiet" onClick={() => { change({ clips: cut.clips.filter((c) => c.key !== clip.key) }); pick((cut.clips[i + 1] ?? cut.clips[i - 1])?.key ?? null); }}><Trash size={16} aria-hidden /> Remove</button>
                  </div>
                  <div className="mt-3 flex flex-wrap items-end gap-x-5 gap-y-3">
                    <Seconds label="Starts at" value={clip.in} min={0} max={clip.out - 0.2} onChange={(v) => { setClip(clip.key, { in: frame(v) }); player.seek(starts[i]); }} />
                    <Seconds label="Ends at" value={clip.out} min={clip.in + 0.2} max={clip.length} onChange={(v) => setClip(clip.key, { out: frame(v) })} />
                    {i > 0 && <Choice label="How it begins" options={JOINS} value={clip.join} onChange={(join) => setClip(clip.key, { join })} />}
                    <Volume value={clip.volume} onChange={(volume) => setClip(clip.key, { volume })} />
                  </div>
                  <div className="mt-4">
                    <p className="label">Subtitles</p>
                    <ul className="space-y-1.5">
                      {clip.subs.map((s) => {
                        const set = (v: Partial<typeof s>) => setClip(clip.key, { subs: clip.subs.map((x) => (x.key === s.key ? { ...x, ...v } : x)) });
                        return (
                          <li key={s.key} className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
                            <input aria-label="Words" maxLength={200} className="field min-w-0 basis-full sm:flex-1" value={s.text} onChange={(e) => set({ text: e.target.value })} />
                            <Seconds quiet label="From" value={s.from} min={0} max={s.to - 0.1} onChange={(from) => set({ from })} />
                            <Seconds quiet label="To" value={s.to} min={s.from + 0.1} max={clip.length} onChange={(to) => set({ to })} />
                            <button className="grid size-9 shrink-0 place-items-center text-mute hover:text-white" aria-label="Delete subtitle" onClick={() => setClip(clip.key, { subs: clip.subs.filter((x) => x.key !== s.key) })}><X size={15} /></button>
                          </li>
                        );
                      })}
                    </ul>
                    <button className="btn btn-quiet mt-1" onClick={() => { const from = round(Math.min(clip.length - 0.5, Math.max(clip.in, clip.in + (here > 0 && here < lengthOf(clip) ? here : 0)))); setClip(clip.key, { subs: [...clip.subs, { key: newKey(), text: "", from, to: round(Math.min(clip.length, from + 1.5)) }] }); }}><Plus size={14} aria-hidden /> Subtitle</button>
                  </div>
                </section>
              )}
              <section className="panel p-4" aria-label="Whole episode">
                <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
                  <Choice label="Subtitles" options={SUBS} value={cut.subs} onChange={(subs) => change({ subs })} />
                  <Choice label="Shape" options={(Object.keys(SIZE) as Cut["ratio"][]).map((id) => ({ id, name: id }))} value={cut.ratio} onChange={(ratio) => change({ ratio })} />
                  <Choice label="Film grain" options={[{ id: "0", name: "Off" }, { id: "5", name: "Light" }, { id: "10", name: "Strong" }]} value={String(cut.grain)} onChange={(g) => change({ grain: Number(g) })} />
                  <Toggle label="Match colours in a scene" on={cut.match} onChange={(match) => change({ match })} />
                  <Toggle label="Fade out at the end" on={cut.endFade} onChange={(endFade) => change({ endFade })} />
                </div>
              </section>
              <section className="panel p-4" aria-label="Music and sounds">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-semibold">Music and sounds</h2>
                  <label className="btn ml-auto cursor-pointer focus-within:outline-2 focus-within:outline-accent"><MusicNotes size={16} aria-hidden /> Add a sound<input type="file" accept=".mp3,.wav,.m4a,audio/mpeg,audio/wav,audio/mp4" className="sr-only" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) upload(f); }} /></label>
                </div>
                {extras.sound.total > 0 && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-raised p-3">
                    <p className="min-w-48 flex-1 text-soft">The script asks for <span className="num">{extras.sound.total}</span> sounds, <span className="num">{extras.sound.ready}</span> {extras.sound.ready === 1 ? "is" : "are"} ready{extras.sound.making > 0 && <>, <span className="num">{extras.sound.making}</span> being made</>}.{extras.sound.missing.length > 0 && <span className="block text-[0.8125rem] text-mute">Missing: {extras.sound.missing.join(", ")}</span>}</p>
                    {extras.sound.missing.length > 0 && <button className="btn" disabled={busy || !connected.includes("wavespeed")} title={connected.includes("wavespeed") ? undefined : "Connect WaveSpeed first, or add your own files on the Sounds page"} onClick={() => run(() => makeSounds(episode.id, cut))}>Make the missing, {usd(extras.sound.usd)}</button>}
                    {extras.sound.ready > 0 && <button className="btn btn-main" disabled={busy} onClick={arrange}>Place them for me</button>}
                  </div>
                )}
                <ul className="mt-1 divide-y divide-line">
                  {cut.sounds.map((s) => (
                    <li key={s.key} className="flex flex-wrap items-end gap-x-5 gap-y-2 py-3">
                      <p className="min-w-32 flex-1 basis-full truncate font-medium xl:basis-auto">{s.name} <span className="num font-normal text-mute">{clock(s.length)}</span></p>
                      <Seconds label="Starts at" value={s.at} min={0} max={3600} onChange={(at) => setSound(s.key, { at })} />
                      <Volume value={s.volume} onChange={(volume) => setSound(s.key, { volume })} />
                      <Toggle label="Quieter under speech" on={s.duck} onChange={(duck) => setSound(s.key, { duck })} />
                      <Toggle label="Repeat" on={s.loop} onChange={(loop) => setSound(s.key, { loop })} />
                      <button className="grid size-9 place-items-center text-mute hover:text-white" aria-label={`Remove ${s.name}`} onClick={() => change({ sounds: cut.sounds.filter((x) => x.key !== s.key) })}><X size={15} /></button>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          </div>

          <Strip cut={cut} starts={starts} total={total} picked={picked} time={player.time} findings={findings} onPick={(key, t) => { pick(key); player.seek(t); }} onTrim={setClip} onDrop={(from, to) => { const clips = [...cut.clips]; clips.splice(to, 0, ...clips.splice(from, 1)); change({ clips }); }} />
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button className="btn" disabled={busy} onClick={() => setAdding(true)}><Plus size={16} aria-hidden /> Clip</button>
            <button className="btn" disabled={!canSplit} onClick={split}><Scissors size={16} aria-hidden /> Split here</button>
            <button className="btn" onClick={() => { const clips = tighten(cut.clips); const off = timeline(cut.clips).total - timeline(clips).total; if (off > 0.04) change({ clips }); setNote({ ok: true, text: off > 0.04 ? `${off.toFixed(1)} s of waiting removed. Pauses between lines were kept.` : "Nothing to tighten" }); }}>Tighten the talking</button>
            {music && <button className="btn" onClick={() => { const r = onBeat(cut.clips, music); if (r.moved) change({ clips: r.clips }); setNote({ ok: true, text: r.moved ? `${r.moved} ${r.moved === 1 ? "cut" : "cuts"} moved to the beat of ${music.name}` : "No cut is close enough to a beat" }); }}>Cut on the beat</button>}
            <button className="btn" disabled={busy || !cut.clips.some((c) => c.subs.length)} title="Listens to every clip on this computer, for free" onClick={() => run(() => timeSubtitles({ clips: cut.clips }), (r) => change((c) => ({ clips: c.clips.map((x) => { const y = r.clips!.find((z) => z.key === x.key); return y ? { ...x, subs: y.subs } : x; }) })))}>Exact subtitle timing</button>
            {extras.sharp.open.length > 0 && connected.includes("wavespeed") && <button className="btn" disabled={busy} onClick={() => run(() => sharpenClips(extras.sharp.open))}>Sharpen {extras.sharp.open.length} {extras.sharp.open.length === 1 ? "clip" : "clips"}, {usd(extras.sharp.usd)}</button>}
            <button className="btn btn-quiet" disabled={busy} onClick={collect}>Start over from the script</button>
            <Note note={note} />
          </div>
          <WorkList work={extras.work} />
          {findings.length > 0 && <Findings title="Check before you make it" list={findings} onGo={(f) => { if (f.clip !== undefined) pick(cut.clips[f.clip].key); player.seek(f.at ?? 0); }} />}
        </>
      )}

      {finished && (
        <section className="mt-8 border-t border-line pt-6" aria-label="Finished episode">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold">Finished episode</h2>
            <p className="num text-mute">{clock(finished.seconds)}, 1080p, <time dateTime={finished.at} suppressHydrationWarning>{new Date(finished.at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}</time></p>
            <div className="ml-auto flex flex-wrap gap-2">
              <a className="btn" href={finished.url} download={`episode-${episode.number}.mp4`}><DownloadSimple size={16} aria-hidden /> Video</a>
              <a className="btn btn-quiet" href={`/api/cut/${episode.id}?as=srt`}>Subtitle file</a>
              {local && <a className="btn btn-quiet" href={`/api/cut/${episode.id}?as=xml`}>For DaVinci or Premiere</a>}
            </div>
          </div>
          <div className="mt-4 grid items-start gap-5 md:grid-cols-[minmax(0,19rem)_1fr]">
            <video key={finished.url} src={finished.url} controls playsInline preload="metadata" className="w-full rounded-xl bg-panel" />
            {finished.findings.length ? <Findings title="Found while checking the finished file" list={finished.findings} /> : <p className="text-good">Checked: no black gaps, frozen pictures, silence or cut words.</p>}
          </div>
        </section>
      )}
      {cut.clips.length > 0 && <Release episode={episode} extras={extras} finished={Boolean(finished)} />}
      {adding && <AddClip library={library} busy={busy} note={note} onClose={() => setAdding(false)} onAdd={(takeId) => run(() => clipOf(takeId), (r) => { const [c] = r.clips!; change(({ clips }) => { const at = clips.findIndex((x) => x.key === picked) + 1 || clips.length; return { clips: [...clips.slice(0, at), c, ...clips.slice(at)] }; }); pick(c.key); setAdding(false); })} />}
    </div>
  );
}

// ── Languages and delivery ─────────────────────────────────
function Release({ episode, extras, finished }: { episode: { id: string }; extras: Extras; finished: boolean }) {
  const { busy, run, note } = useAct();
  const [code, setCode] = useState("");
  const [series, setSeries] = useState(extras.site.series);
  const { languages, connected, site } = extras;
  const open = languages.filter((l) => !l.ready).length;
  const codes = languages.map((l) => l.lang);
  return (
    <section className="mt-8 grid gap-5 border-t border-line pt-6 lg:grid-cols-2" aria-label="Languages and Theater Suite">
      <div>
        <h2 className="text-lg font-semibold">Subtitle languages</h2>
        <p className="mt-1 max-w-prose text-soft">Separate files, so viewers choose on Flimza. English comes from the edit.</p>
        <ul className="mt-3 flex flex-wrap gap-1.5">
          {languages.map((l) => (
            <li key={l.lang} className="flex h-9 items-center rounded-lg border border-line pl-3">
              {l.ready ? <a className="hover:underline" href={`/api/cut/${episode.id}?as=vtt&lang=${l.lang}`} title="Download">{l.name}</a> : <span className="text-mute">{l.name}</span>}
              <button className="grid size-9 place-items-center text-mute hover:text-white" aria-label={`Remove ${l.name}`} disabled={busy} onClick={() => run(() => saveLanguages(codes.filter((c) => c !== l.lang)))}><X size={13} /></button>
            </li>
          ))}
        </ul>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button className="btn" disabled={busy || !open || !connected.includes("deepseek")} title={connected.includes("deepseek") ? undefined : "Connect DeepSeek first"} onClick={() => run(() => translateSubtitles(episode.id))}>{busy ? "Working" : open ? `Translate ${open} ${open === 1 ? "language" : "languages"}` : "All translated"}</button>
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (code.trim()) run(() => saveLanguages([...codes, code.trim()]), () => setCode("")); }}><input aria-label="Language code" className="field !w-28" placeholder="nl" value={code} onChange={(e) => setCode(e.target.value)} /><button className="btn btn-quiet" disabled={busy || !code.trim()}>Add{code.trim() && languageName(code.trim()) !== code.trim() ? ` ${languageName(code.trim())}` : ""}</button></form>
        </div>
        {!connected.includes("deepseek") && <p className="mt-2 text-[0.8125rem] text-mute">Translating needs DeepSeek in Connections. An episode costs about a cent.</p>}
      </div>
      <div>
        <h2 className="text-lg font-semibold">Theater Suite</h2>
        <p className="mt-1 max-w-prose text-soft">Sends the episode, its picture and the subtitles as a draft. Publishing stays with you.</p>
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <label className="block"><span className="label">Series on Flimza</span><input className="field !w-48" value={series} placeholder="dracula" onChange={(e) => setSeries(e.target.value)} /></label>
          <button className="btn btn-main" disabled={busy || !finished || !series.trim() || !connected.includes("flimza")} onClick={() => run(async () => { if (series !== site.series) { const r = await saveSite(site.seasonId, series); if (!r.ok) return { ok: false, error: "Write the short name of the series on Flimza, such as dracula" }; } return sendToSite(episode.id); })}>{busy ? "Working" : site.sent ? "Send again" : "Send as a draft"}</button>
        </div>
        {site.sent && <p className="mt-2 text-soft"><a className="underline underline-offset-2 hover:text-white" href={site.sent.review} target="_blank" rel="noreferrer">Open the draft</a> with {site.sent.languages.length} {site.sent.languages.length === 1 ? "language" : "languages"}.{!site.sent.current && " The episode was made again since then."}</p>}
        {!connected.includes("flimza") ? <p className="mt-2 text-[0.8125rem] text-mute">Add the Flimza key in Connections first.</p> : !finished && <p className="mt-2 text-[0.8125rem] text-mute">Make the episode first.</p>}
      </div>
      <div className="lg:col-span-2"><Note note={note} /></div>
    </section>
  );
}

// ── Player ─────────────────────────────────────────────────
type Player = ReturnType<typeof usePlayer>;
/** Plays the edit from the clips themselves, so every change can be seen at once. */
function usePlayer(cut: Cut) {
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const videos = useRef(new Map<string, HTMLVideoElement>());
  const audios = useRef(new Map<string, HTMLAudioElement>());
  const { starts, total } = useMemo(() => timeline(cut.clips), [cut.clips]);
  const index = Math.max(0, starts.findLastIndex((s) => s <= time + 0.001));
  const state = useRef({ cut, starts, total, time, index });
  useEffect(() => void (state.current = { cut, starts, total, time, index }));
  const clip = cut.clips[index];

  // the picture follows the clock: jump only when it is clearly off
  useEffect(() => {
    if (!clip) return;
    const v = videos.current.get(clip.key);
    if (!v) return;
    const want = clip.in + time - starts[index];
    if (Math.abs(v.currentTime - want) > (playing ? 0.35 : 0.02)) v.currentTime = want;
    v.volume = Math.min(1, clip.volume);
    if (playing && v.paused) v.play().catch(() => {});
    for (const [k, o] of videos.current) if (k !== clip.key || !playing) o.pause();
  }, [clip, index, time, playing, starts]);

  useEffect(() => {
    const talk = cut.clips.flatMap((c, n) => c.speech.map(([a, b]) => [starts[n] + a - c.in, starts[n] + b - c.in]));
    for (const s of cut.sounds) {
      const a = audios.current.get(s.key);
      if (!a) continue;
      const t = time - s.at;
      const on = playing && t >= 0 && (s.loop || t < s.length) && time < Math.min(total, s.to ?? total);
      const quiet = s.duck && talk.some(([x, y]) => time > x - 0.1 && time < y + 0.3);
      a.volume = Math.min(1, s.volume * (quiet ? 0.35 : 1));
      if (!on) a.pause();
      else {
        const want = s.loop ? t % s.length : t;
        if (Math.abs(a.currentTime - want) > 0.3) a.currentTime = want;
        if (a.paused) a.play().catch(() => {});
      }
    }
  }, [cut, starts, time, total, playing]);

  useEffect(() => {
    if (!playing) return;
    let id = 0;
    let before = performance.now();
    const tick = (now: number) => {
      const s = state.current;
      const c = s.cut.clips[s.index];
      const v = c && videos.current.get(c.key);
      // wait while a clip is still loading, so that sound and picture stay together
      const step = v && v.readyState < 3 && !v.ended ? 0 : Math.min(0.1, (now - before) / 1000);
      before = now;
      const next = s.time + step;
      if (next >= s.total) {
        setTime(0);
        setPlaying(false);
        return;
      }
      setTime(next);
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [playing]);

  return {
    time: Math.min(time, total),
    playing,
    index,
    videos,
    audios,
    toggle: () => setPlaying((p) => !p),
    seek: (t: number) => setTime(Math.max(0, Math.min(t, 3600))),
  };
}

function Screen({ cut, player, total }: { cut: Cut; player: Player; total: number }) {
  const { index, videos, audios, time } = player;
  const [w, h] = SIZE[cut.ratio];
  const sub = cut.subs === "off" ? undefined : cues(cut).find((c) => time >= c.from && time < c.to);
  return (
    <div className="lg:sticky lg:top-4 lg:self-start">
      <div className="relative mx-auto w-full max-w-76 overflow-hidden rounded-xl bg-panel [container-type:inline-size]" style={{ aspectRatio: `${w} / ${h}` }}>
        {cut.clips.map((c, i) => (i === index || i === index + 1) && (
          <video key={c.key} ref={(el) => { if (el) videos.current.set(c.key, el); else videos.current.delete(c.key); }} src={media(c.videoKey)} playsInline preload="auto" className={clsx("absolute inset-0 size-full object-cover", i !== index && "invisible")} />
        ))}
        {sub && <p className={clsx("absolute left-1/2 w-[80%] -translate-x-1/2 translate-y-1/2 text-balance text-center leading-tight text-white", h > w ? "bottom-[24%]" : "bottom-[9%]", cut.subs === "strong" ? "text-[7.4cqw] font-bold" : "text-[5cqw] font-semibold", cut.subs !== "boxed" && "[text-shadow:0_0_2px_#000,0_1px_6px_rgb(0_0_0/.9)]")}><span className={clsx(cut.subs === "boxed" && "inline-block rounded-md bg-black/70 px-[2.4cqw] py-[1.6cqw]")}>{sub.text}</span></p>}
      </div>
      {cut.sounds.map((s) => <audio key={s.key} ref={(el) => { if (el) audios.current.set(s.key, el); else audios.current.delete(s.key); }} src={media(s.fileKey)} preload="auto" loop={s.loop} />)}
      <div className="mx-auto mt-3 flex max-w-76 items-center gap-3">
        <button className="btn btn-main !size-10 !p-0" onClick={player.toggle} aria-label={player.playing ? "Pause" : "Play"}>{player.playing ? <Pause size={17} weight="fill" /> : <Play size={17} weight="fill" />}</button>
        <input type="range" aria-label="Position" className="min-w-0 flex-1 accent-white" min={0} max={total} step={1 / FPS} value={time} onChange={(e) => player.seek(Number(e.target.value))} />
        <span className="num text-xs text-soft">{clock(time)} / {clock(total)}</span>
      </div>
      <p className="mx-auto mt-2 max-w-76 text-xs text-mute">Dissolves, matched colours and grain appear in the finished episode.</p>
    </div>
  );
}

// ── Timeline ───────────────────────────────────────────────
function Strip({ cut, starts, total, picked, time, findings, onPick, onTrim, onDrop }: { cut: Cut; starts: number[]; total: number; picked: string | null; time: number; findings: Finding[]; onPick: (key: string, t: number) => void; onTrim: (key: string, set: Partial<CutClip>, undo?: boolean) => void; onDrop: (from: number, to: number) => void }) {
  const [zoom, setZoom] = useState(1);
  const px = Math.max(12, 900 / Math.max(total, 1)) * zoom; // pixels per second
  const drag = useRef<{ x: number; from: number; first: boolean } | null>(null);
  const [lifted, lift] = useState<number | null>(null);
  const handle = (c: CutClip, side: "in" | "out") => ({
    onPointerDown: (e: React.PointerEvent) => { e.preventDefault(); e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, from: c[side], first: true }; },
    onPointerMove: (e: React.PointerEvent) => {
      const d = drag.current;
      if (!d) return;
      const v = frame(d.from + (e.clientX - d.x) / px);
      onTrim(c.key, side === "in" ? { in: Math.max(0, Math.min(v, c.out - 0.25)) } : { out: Math.min(c.length, Math.max(v, c.in + 0.25)) }, d.first);
      d.first = false;
    },
    onPointerUp: () => void (drag.current = null),
    onPointerCancel: () => void (drag.current = null),
  });
  return (
    <section className="panel mt-5 p-3" aria-label="Timeline">
      <div className="mb-2 flex items-center gap-3 px-1"><p className="num text-soft">{cut.clips.length} {cut.clips.length === 1 ? "clip" : "clips"}, {clock(total)}</p><label className="ml-auto flex items-center gap-2 text-xs text-mute">Zoom<input type="range" min={0.6} max={6} step={0.1} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="w-28 accent-white" /></label></div>
      <div className="overflow-x-auto pb-2">
        <div className="relative" style={{ width: total * px + 2 }}>
          <ol className="relative h-24">
            {cut.clips.map((c, i) => {
              const bad = findings.some((f) => f.clip === i && f.level === "fix");
              return (
                <li key={c.key} className="absolute top-0 h-full" style={{ left: starts[i] * px, width: lengthOf(c) * px }} draggable onDragStart={() => lift(i)} onDragEnd={() => lift(null)} onDragOver={(e) => e.preventDefault()} onDrop={() => { if (lifted !== null && lifted !== i) onDrop(lifted, i); lift(null); }}>
                  <button aria-pressed={c.key === picked} aria-label={`${c.name}, ${lengthOf(c).toFixed(1)} seconds`} onClick={(e) => { const box = e.currentTarget.getBoundingClientRect(); onPick(c.key, e.detail ? starts[i] + Math.min(lengthOf(c) - 0.05, Math.max(0, (e.clientX - box.left) / px)) : starts[i]); }} className={clsx("relative block size-full overflow-hidden rounded-lg border bg-raised text-left", c.key === picked ? "border-white" : bad ? "border-bad" : "border-line", lifted === i && "opacity-40")} style={c.posterKey ? { backgroundImage: `linear-gradient(#0000 50%, #000c), url(${media(c.posterKey)})`, backgroundSize: "auto, auto 100%", backgroundRepeat: "no-repeat, repeat-x" } : undefined}>
                    <span className="absolute inset-x-2 bottom-1.5 truncate text-[0.6875rem] font-medium">{c.name}</span>
                    {/* where someone talks */}
                    {c.speech.map(([a, b], n) => b > c.in && a < c.out && <span key={n} className="absolute top-0 h-1 bg-acting" style={{ left: (Math.max(a, c.in) - c.in) * px, width: (Math.min(b, c.out) - Math.max(a, c.in)) * px }} />)}
                  </button>
                  {i > 0 && c.join !== "cut" && <span aria-hidden className={clsx("pointer-events-none absolute left-0 top-0 h-full rounded-l-lg", c.join === "fade" ? "bg-gradient-to-r from-white/50 to-transparent" : "bg-gradient-to-r from-black to-transparent")} style={{ width: Math.max(8, overlap(cut.clips, i) * px) }} />}
                  {c.key === picked && (["in", "out"] as const).map((side) => <span key={side} {...handle(c, side)} aria-hidden className={clsx("absolute top-0 z-10 flex h-full w-3 cursor-ew-resize touch-none items-center justify-center bg-white", side === "in" ? "left-0 rounded-l-lg" : "right-0 rounded-r-lg")}><span className="h-6 w-0.5 rounded bg-black/50" /></span>)}
                </li>
              );
            })}
          </ol>
          {cut.sounds.map((s) => { const plays = Math.min((s.to ?? total) - s.at, total - s.at, s.loop ? Infinity : s.length); return plays > 0 && <div key={s.key} className="relative mt-1 h-6"><div className="absolute h-full truncate rounded bg-accent/30 px-2 text-[0.6875rem] leading-6" style={{ left: s.at * px, width: Math.max(4, plays * px) }}>{s.name}</div></div>; })}
          <span aria-hidden className="pointer-events-none absolute top-0 z-20 h-full w-0.5 bg-accent" style={{ left: time * px }} />
        </div>
      </div>
    </section>
  );
}

// ── Small parts ────────────────────────────────────────────
function Findings({ title, list, onGo }: { title: string; list: Finding[]; onGo?: (f: Finding) => void }) {
  return (
    <section className="mt-4">
      <h3 className="font-medium text-warn">{title}</h3>
      <ul className="mt-2 space-y-1">{list.map((f, i) => <li key={i} className="flex gap-3">{f.at === undefined ? <span className="w-14 shrink-0" /> : onGo ? <button className="num w-14 shrink-0 text-left text-soft underline underline-offset-2 hover:text-white" onClick={() => onGo(f)}>{clock(f.at)}</button> : <span className="num w-14 shrink-0 text-mute">{clock(f.at)}</span>}<span className={f.level === "fix" ? "text-bad" : "text-soft"}>{f.text}</span></li>)}</ul>
    </section>
  );
}

function Choice<T extends string>({ label, options, value, onChange }: { label: string; options: { id: T; name: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div role="group" aria-label={label}>
      <span className="label">{label}</span>
      <div className="flex rounded-[9px] bg-white/[0.06] p-0.5">{options.map((o) => <button key={o.id} aria-pressed={o.id === value} onClick={() => onChange(o.id)} className={clsx("h-9 rounded-[7px] px-3 text-[0.8125rem] font-medium", o.id === value ? "bg-white text-black" : "text-soft hover:text-white")}>{o.name}</button>)}</div>
    </div>
  );
}

const Toggle = ({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) => (
  <label className="flex h-10 cursor-pointer items-center gap-2 text-soft"><input type="checkbox" className="size-4 accent-white" checked={on} onChange={(e) => onChange(e.target.checked)} />{label}</label>
);
const Volume = ({ value, onChange }: { value: number; onChange: (v: number) => void }) => (
  <label className="block"><span className="label num">Volume {Math.round(value * 100)}%</span><input type="range" min={0} max={2} step={0.05} value={value} onChange={(e) => onChange(Number(e.target.value))} className="block h-10 w-28 accent-white" /></label>
);

/** A number of seconds. It takes effect when you leave the field, so half-typed numbers do nothing. */
function Seconds({ label, value, min, max, onChange, quiet }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void; quiet?: boolean }) {
  const [typed, setTyped] = useState<string | null>(null);
  const done = () => {
    const v = Number(typed?.replace(",", "."));
    if (typed !== null && typed.trim() && Number.isFinite(v)) onChange(round(Math.min(max, Math.max(min, v))));
    setTyped(null);
  };
  return (
    <label className="block shrink-0">
      <span className={quiet ? "sr-only" : "label"}>{label}</span>
      <span className="relative block"><input inputMode="decimal" className="field num !w-20 !pr-6" value={typed ?? value.toFixed(2)} onChange={(e) => setTyped(e.target.value)} onBlur={done} onKeyDown={(e) => e.key === "Enter" && done()} /><span aria-hidden className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-mute">s</span></span>
    </label>
  );
}

function AddClip({ library, busy, note, onClose, onAdd }: { library: LibraryClip[]; busy: boolean; note: { ok: boolean; text: string } | null; onClose: () => void; onAdd: (takeId: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);
  return (
    <dialog ref={dialog} aria-label="Add a clip" onClose={onClose} onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()} className="panel m-auto w-[min(56rem,calc(100vw-2rem))] p-0 text-white backdrop:bg-black/70">
      <div className="p-5">
        <div className="flex items-center"><h2 className="text-lg font-semibold">Add a clip</h2><button className="btn btn-quiet ml-auto" onClick={() => dialog.current?.close()} aria-label="Close"><X size={18} /></button></div>
        <Note note={note && !note.ok ? note : null} />
        {library.length ? (
          <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">
            {library.map((c) => <li key={c.takeId}><button disabled={busy} onClick={() => onAdd(c.takeId)} className="block w-full overflow-hidden rounded-lg border border-line text-left hover:border-white/50 disabled:opacity-50"><video src={c.video} poster={c.poster ?? undefined} muted loop playsInline preload="none" className="aspect-[9/16] w-full bg-raised object-cover" onMouseEnter={(e) => void e.currentTarget.play().catch(() => {})} onMouseLeave={(e) => e.currentTarget.pause()} /><span className="block truncate px-2 py-1.5 text-xs">{c.name}</span></button></li>)}
          </ul>
        ) : <p className="py-10 text-center text-soft">There are no clips yet. Make one in Create or send a scene to production.</p>}
      </div>
    </dialog>
  );
}
