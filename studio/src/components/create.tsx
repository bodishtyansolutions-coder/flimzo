"use client";
import { At, FilmSlate, Heart, ImageSquare, MagicWand, Minus, Plus, Quotes, UploadSimple, WarningCircle, X } from "@phosphor-icons/react";
import clsx from "clsx";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { chooseLook, createShot, createStills, endOfClip, likePicture, removeUpload, type CreateInput, type Result } from "@/lib/actions";
import type { ShotPicture } from "@/lib/db/schema";
import { FEELINGS, mergeDirection, type Direction, type Feeling } from "@/lib/direction";
import { usd } from "@/lib/format";
import type { Library, LibraryPicture } from "@/lib/library";
import type { Live, LiveShot } from "@/lib/live";
import { clampSeconds, MODELS, PICTURE_USD, priceOf, isFree } from "@/lib/models";
import { namedIn, pictureCount } from "@/lib/prompt";
import type { Limits } from "@/lib/settings";
import { Shot, ShotSheet } from "./live";
import { LookBar } from "./look";
import { Sketch } from "./sketch";
import { Note, Sure, useAct } from "./ui";

type Look = { id: string; seriesId: string; name: string; type: "character" | "location"; locked: boolean; kinds: string[]; picture: string | null };
export type Start = { prompt: string; seriesId: string | null; model?: string; seconds?: number; ratio?: string; direction: Direction; pictures: ShotPicture[] };
type Ratio = "9:16" | "16:9" | "1:1";
const RATIOS: { id: Ratio; label: string }[] = [{ id: "9:16", label: "Phone, 9:16" }, { id: "16:9", label: "Wide, 16:9" }, { id: "1:1", label: "Square" }];
const USES: { id: ShotPicture["use"]; label: string }[] = [{ id: "start", label: "First frame" }, { id: "look", label: "Light and mood" }, { id: "object", label: "Object" }, { id: "place", label: "Place" }, { id: "pose", label: "Pose" }];

export function Create({ start, series, assets, connected, limits, library, first }: { start: Start | null; series: { id: string; title: string; direction: Direction }[]; assets: Look[]; connected: string[]; limits: Limits; library: Library; first: LiveShot[] }) {
  const usable = MODELS.filter((m) => m.provider === "practice" || connected.includes(m.provider));
  const [text, setText] = useState(start?.prompt ?? "");
  const [seriesId, setSeries] = useState<string | null>(start ? start.seriesId : series[0]?.id ?? null);
  const [mode, setMode] = useState<"video" | "picture">("video");
  const [modelId, setModel] = useState(usable.find((m) => m.id === start?.model)?.id ?? usable.find((m) => !isFree(m))?.id ?? "practice");
  const [seconds, setSeconds] = useState(start?.seconds ?? 5);
  const [ratio, setRatio] = useState<Ratio>((start?.ratio as Ratio) ?? "9:16");
  const [count, setCount] = useState(1);
  const [direction, setDirection] = useState<Direction>(start?.direction ?? {});
  const [pictures, setPictures] = useState<ShotPicture[]>(start?.pictures ?? []);
  const [picking, setPicking] = useState(false);
  const [shots, setShots] = useState(first);
  const [open, setOpen] = useState<string | null>(null);
  const { busy, run, note, setNote } = useAct();
  const router = useRouter();
  const box = useRef<HTMLTextAreaElement>(null);

  const finished = useRef(first.filter((s) => s.video).length);
  const ask = useCallback(async () => {
    const r = await fetch("/api/live?only=free", { cache: "no-store" }).catch(() => null);
    if (!r?.ok) return;
    const { shots: now } = (await r.json()) as Pick<Live, "shots">;
    setShots(now);
    const n = now.filter((s) => s.video).length;
    if (n !== finished.current) {
      finished.current = n;
      router.refresh(); // new clips also belong in the library
    }
  }, [router]);
  useEffect(() => {
    const t = setInterval(ask, 2000);
    return () => clearInterval(t);
  }, [ask]);

  const mine = assets.filter((a) => a.seriesId === seriesId);
  const cast = [...mine.filter((a) => a.type === "character" && namedIn(text, mine.filter((x) => x.type === "character")).includes(a.id)), ...mine.filter((a) => a.type === "location" && text.includes(a.name))];
  const open_ = cast.filter((a) => !a.locked);
  const model = MODELS.find((m) => m.id === modelId)!;
  const most = mode === "picture" ? 10 : model.maxPictures;
  const length = clampSeconds(model, seconds);
  const shown = Math.min(pictures.length, most) + pictureCount(cast, Math.max(0, most - pictures.length));
  const price = count * (mode === "picture" ? PICTURE_USD : priceOf(model, length, shown));
  const from = series.find((s) => s.id === seriesId);
  const crowded = pictures.length + cast.length > most;
  const canPicture = connected.includes("meta");

  /** Puts text where the cursor is. */
  const insert = (words: string, replace = 0) => {
    const at = box.current?.selectionStart ?? text.length;
    const before = text.slice(0, at - replace);
    const gap = before && !/\s$/.test(before) ? " " : "";
    const next = before + gap + words + text.slice(at);
    setText(next);
    const cursor = (before + gap + words).length - (words.endsWith('"') ? 1 : 0);
    box.current?.focus();
    requestAnimationFrame(() => box.current?.setSelectionRange(cursor, cursor));
  };
  const add = (p: ShotPicture) => {
    setPictures((o) => (o.some((x) => x.fileKey === p.fileKey) ? o : [...o.filter((x) => p.use !== "start" || x.use !== "start"), p].slice(0, 12)));
    setPicking(false);
  };
  const feel = (id: string, f: Feeling | null) => setDirection((o) => {
    const rest = Object.fromEntries(Object.entries(o.feelings ?? {}).filter(([k]) => k !== id));
    return { ...o, feelings: f ? { ...rest, [id]: f } : rest };
  });
  const send = () => {
    const input: CreateInput = { prompt: text, seriesId, model: modelId, seconds: length, ratio, count, assetIds: cast.map((a) => a.id), pictures, direction: { ...direction, feelings: Object.fromEntries(Object.entries(direction.feelings ?? {}).filter(([k]) => cast.some((a) => a.id === k))) } };
    run(() => (mode === "picture" ? createStills(input) : createShot(input)), () => void ask());
  };

  const batches = [...new Map(shots.map((s) => [s.batchId, s.batch]))];
  const current = shots.find((s) => s.id === open);
  const made = library.pictures.filter((p) => p.source === "made").slice(0, 10);

  return (
    <>
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="text-xl font-semibold">Create</h1>
        {series.length > 0 && <select aria-label="Series" className="field w-auto" value={seriesId ?? ""} onChange={(e) => setSeries(e.target.value || null)}>{series.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}<option value="">No series</option></select>}
      </header>

      <form className="panel mt-5 focus-within:border-white/25" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <div className="grid lg:grid-cols-[1fr_12rem]">
          <div className="min-w-0 space-y-4 p-4 sm:p-5">
            <SceneText box={box} text={text} setText={setText} looks={mine} insert={insert} />
            {cast.length > 0 && (
              <ul className="flex flex-wrap gap-2" aria-label="In this shot">
                {cast.map((a) => <Person key={a.id} a={a} feeling={direction.feelings?.[a.id]} feel={(f) => feel(a.id, f)} speak={() => insert(`${a.name} says: ""`)} />)}
              </ul>
            )}
            <div className="flex flex-wrap items-center gap-2">
              {pictures.map((p) => (
                <span key={p.fileKey} className="flex items-center gap-2 rounded-[10px] border border-line bg-raised p-1.5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/api/media/${p.fileKey}`} alt={p.name} className="size-9 rounded-md object-cover" />
                  <select aria-label={`What to take from ${p.name}`} className="h-9 rounded-md bg-transparent [&>option]:bg-raised" value={p.use} onChange={(e) => { const use = e.target.value as ShotPicture["use"]; setPictures((o) => o.map((x) => (x.fileKey === p.fileKey ? { ...x, use } : use === "start" && x.use === "start" ? { ...x, use: "look" } : x))); }}>{USES.map((u) => <option key={u.id} value={u.id}>{u.label}</option>)}</select>
                  <button type="button" className="grid size-9 place-items-center rounded-md text-mute hover:text-white" aria-label={`Remove ${p.name}`} onClick={() => setPictures((o) => o.filter((x) => x !== p))}><X size={15} /></button>
                </span>
              ))}
              <button type="button" className="btn" onClick={() => setPicking(true)}><Plus size={16} aria-hidden /> Library</button>
              <button type="button" className="btn" onClick={() => insert("@")}><At size={16} aria-hidden /> Character or place</button>
              {connected.includes("deepseek") && <button type="button" className="btn" disabled={busy || text.trim().length < 5} onClick={() => run(() => chooseLook(text, seriesId), (r) => setDirection((o) => mergeDirection(r.direction, o)))}><MagicWand size={16} aria-hidden /> Choose the look for me</button>}
            </div>
            <LookBar scope="shot" value={direction} onChange={setDirection} ratio={ratio} from={from && { name: "Series", direction: from.direction }} />
          </div>
          <aside className="hidden place-items-center border-l border-line p-4 lg:grid"><Sketch d={mergeDirection(from?.direction, direction)} ratio={ratio} className="w-full max-w-40 rounded-lg" /></aside>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-line p-3 sm:px-5">
          <div role="group" aria-label="What to make" className="flex rounded-[9px] bg-white/5 p-0.5">
            {([["video", "Video", FilmSlate], ["picture", "Picture", ImageSquare]] as const).map(([m, label, Icon]) => <button type="button" key={m} aria-pressed={mode === m} onClick={() => setMode(m)} className={clsx("flex h-8 items-center gap-1.5 rounded-lg px-3 font-medium", mode === m ? "bg-white text-black" : "text-soft hover:text-white")}><Icon size={16} aria-hidden /> {label}</button>)}
          </div>
          {mode === "video" && <select aria-label="Model" className="field w-auto" value={modelId} onChange={(e) => setModel(e.target.value)}>{usable.map((m) => <option key={m.id} value={m.id}>{m.name}, {m.resolution}</option>)}</select>}
          {mode === "video" && <label className="flex h-[2.375rem] items-center gap-2.5 rounded-[9px] border border-line px-3"><span className="sr-only">Length</span><input type="range" min={model.minSeconds} max={model.maxSeconds} value={length} onChange={(e) => setSeconds(Number(e.target.value))} className="w-24 accent-accent" /><span className="num w-9 text-right">{length} s</span></label>}
          <select aria-label="Shape" className="field w-auto" value={ratio} onChange={(e) => setRatio(e.target.value as Ratio)}>{RATIOS.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</select>
          <div role="group" aria-label="Versions" className="flex items-center rounded-[9px] border border-line">
            <button type="button" className="grid size-9 place-items-center text-soft disabled:opacity-30" disabled={count < 2} onClick={() => setCount(count - 1)} aria-label="Fewer versions"><Minus size={14} /></button>
            <span className="num min-w-20 text-center">{count} {count === 1 ? "version" : "versions"}</span>
            <button type="button" className="grid size-9 place-items-center text-soft disabled:opacity-30" disabled={count > 3} onClick={() => setCount(count + 1)} aria-label="More versions"><Plus size={14} /></button>
          </div>
          <div className="ml-auto flex items-center gap-3">
            <Note note={note} />
            <button className="btn btn-main !min-h-11 !px-6" disabled={busy || text.trim().length < 5 || open_.length > 0 || crowded || (mode === "picture" && !canPicture)}>{busy ? "Working" : mode === "picture" ? "Make pictures" : "Make it"}<span className="num font-normal text-black/60">{price ? usd(price) : "Free"}</span></button>
          </div>
          {open_.length > 0 && <p className="w-full text-[0.8125rem] text-warn">Lock first, so the look can&apos;t change: {open_.map((a, i) => <span key={a.id}>{i > 0 && ", "}<Link href={`/assets/${a.id}`} className="underline underline-offset-2">{a.name}</Link></span>)}</p>}
          {crowded && <p className="w-full text-[0.8125rem] text-warn">{mode === "picture" ? "A picture" : model.name} takes {most} pictures at most. Remove some.</p>}
          {mode === "picture" && !canPicture && <p className="w-full text-[0.8125rem] text-warn">Pictures are made by Muse Image. <Link href="/connections" className="underline underline-offset-2">Add the Meta key</Link></p>}
          {price > 0 && !limits.paidOn && (mode === "video" || canPicture) && <p className="w-full text-[0.8125rem] text-warn">Paid services are off, so {mode === "video" ? "the shot will wait" : "no picture can be made"}. <Link href="/costs" className="underline underline-offset-2">Open Costs</Link></p>}
        </div>
      </form>

      {made.length > 0 && (
        <section className="mt-7"><h2 className="font-semibold">Pictures</h2>
          <ul className="mt-2.5 grid grid-cols-3 gap-3 sm:grid-cols-5 xl:grid-cols-8">{made.map((p) => <li key={p.id}><Still p={p} onUse={() => { add({ fileKey: p.fileKey, name: p.name, use: "start" }); setMode("video"); }} label="Film this" /></li>)}</ul>
        </section>
      )}
      {batches.map(([id, title]) => (
        <section key={id} className="mt-7">
          <h2 className="truncate font-semibold">{title}</h2>
          <ul className="mt-2.5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">{shots.filter((s) => s.batchId === id).map((s) => <li key={s.id}><Shot s={s} onOpen={() => setOpen(s.id)} /></li>)}</ul>
        </section>
      ))}
      {current && <ShotSheet key={current.id} s={current} faceMin={limits.faceMin} onClose={() => setOpen(null)} ask={ask} />}
      {picking && <LibraryPanel library={library} looks={mine} onClose={() => setPicking(false)} add={add} name={(n) => { setPicking(false); insert(`@${n} `); }} fail={(t) => { setPicking(false); setNote({ ok: false, text: t }); }} />}
    </>
  );
}

/** The scene in plain words. Typing @ offers the characters and places of the series. */
function SceneText({ box, text, setText, looks, insert }: { box: React.RefObject<HTMLTextAreaElement | null>; text: string; setText: (t: string) => void; looks: Look[]; insert: (words: string, replace?: number) => void }) {
  const [at, setAt] = useState<number | null>(null); // cursor position
  const [on, setOn] = useState(0);
  const typed = at === null ? undefined : text.slice(0, at).match(/@([\p{L}\p{N}'-]*(?: [\p{L}\p{N}'-]*)?)$/u)?.[1];
  const found = typed === undefined ? [] : looks.filter((l) => l.name !== typed.trim() && l.name.toLowerCase().includes(typed.toLowerCase())).slice(0, 7);
  const choose = (l: Look) => { insert(`@${l.name} `, typed!.length + 1); setAt(null); };
  return (
    <div className="relative">
      <textarea
        ref={box} aria-label="The scene" rows={4} maxLength={4000} value={text}
        role="combobox" aria-expanded={found.length > 0} aria-controls="names" aria-autocomplete="list" aria-activedescendant={found.length ? `name-${on}` : undefined}
        placeholder="What happens? Type @ for a character or a place."
        onChange={(e) => { setText(e.target.value); setOn(0); setAt(e.target.selectionStart); }}
        onSelect={(e) => setAt(e.currentTarget.selectionStart)}
        onBlur={() => setTimeout(() => setAt(null), 150)}
        onKeyDown={(e) => {
          if (!found.length) return;
          if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setOn((on + (e.key === "ArrowDown" ? 1 : -1) + found.length) % found.length); }
          else if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); choose(found[Math.min(on, found.length - 1)]); }
          else if (e.key === "Escape") setAt(null);
        }}
        className="block min-h-28 w-full resize-none bg-transparent text-lg leading-relaxed !outline-none [field-sizing:content] placeholder:text-white/40"
      />
      {found.length > 0 && (
        <ul id="names" role="listbox" aria-label="Characters and places" className="absolute left-0 top-full z-10 w-72 overflow-hidden rounded-xl border border-line bg-raised p-1 shadow-2xl shadow-black">
          {found.map((l, i) => (
            <li key={l.id} id={`name-${i}`} role="option" aria-selected={i === on} onPointerDown={(e) => { e.preventDefault(); choose(l); }} onPointerEnter={() => setOn(i)} className={clsx("flex cursor-pointer items-center gap-2.5 rounded-lg p-1.5", i === on && "bg-white/10")}>
              <Face a={l} /><span className="min-w-0"><span className="block truncate font-medium">{l.name}</span><span className="block text-xs text-mute">{l.type === "character" ? "Character" : "Place"}{!l.locked && ", not locked yet"}</span></span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Face({ a }: { a: Look }) {
  // eslint-disable-next-line @next/next/no-img-element
  return a.picture ? <img src={a.picture} alt="" className="size-9 shrink-0 rounded-md object-cover object-top" /> : <span className="grid size-9 shrink-0 place-items-center rounded-md bg-white/10 font-semibold text-soft" aria-hidden>{a.name[0]}</span>;
}

const LEVEL_NAMES = ["Hidden", "Clear", "Full"];
function Person({ a, feeling, feel, speak }: { a: Look; feeling?: Feeling; feel: (f: Feeling | null) => void; speak: () => void }) {
  return (
    <li className="flex items-center gap-2 rounded-[10px] border border-line bg-raised p-1.5 pr-2.5">
      <Face a={a} />
      <span className="min-w-0">
        <span className="flex items-center gap-1.5 text-xs font-medium leading-tight">{a.name}{!a.locked && <WarningCircle size={13} weight="fill" className="text-warn" aria-label="Not locked yet" />}</span>
        {a.type === "character" ? (
          <span className="flex items-center gap-2">
            <select aria-label={`What ${a.name} feels`} className="h-6 rounded bg-transparent text-soft [&>option]:bg-raised" value={feeling?.id ?? ""} onChange={(e) => feel(e.target.value ? { id: e.target.value, level: feeling?.level ?? 2 } : null)}><option value="">Feeling: Auto</option>{FEELINGS.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select>
            {feeling && <select aria-label="How strongly" className="h-6 rounded bg-transparent text-soft [&>option]:bg-raised" value={feeling.level} onChange={(e) => feel({ ...feeling, level: Number(e.target.value) as Feeling["level"] })}>{LEVEL_NAMES.map((n, i) => <option key={n} value={i + 1}>{n}</option>)}</select>}
          </span>
        ) : <span className="block text-xs text-mute">Place</span>}
      </span>
      {a.type === "character" && <button type="button" className="grid size-9 place-items-center rounded-md text-mute hover:text-white" onClick={speak} aria-label={`Add a line for ${a.name}`} title="Add a line"><Quotes size={16} /></button>}
    </li>
  );
}

function Still({ p, onUse, label }: { p: LibraryPicture; onUse: () => void; label: string }) {
  const { busy, run } = useAct();
  return (
    <figure className="panel group relative overflow-hidden">
      <button type="button" className="block w-full" onClick={onUse} aria-label={`${label}: ${p.name}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={p.url} alt="" loading="lazy" className="aspect-[4/5] w-full object-cover" />
        <span className="block truncate px-2.5 py-1.5 text-left text-[0.8125rem] font-medium">{label}</span>
      </button>
      {p.faceScore !== null && <span className="num absolute left-2 top-2 rounded-md bg-black/70 px-1.5 py-0.5 text-xs">Face {Math.max(0, Math.round(p.faceScore * 100))}</span>}
      <button type="button" disabled={busy} aria-pressed={p.liked} aria-label="Like" onClick={() => run(() => likePicture(p.id, !p.liked))} className="absolute right-1.5 top-1.5 grid size-9 place-items-center rounded-full bg-black/60"><Heart size={16} weight={p.liked ? "fill" : "regular"} /></button>
    </figure>
  );
}

const SHELVES = ["Pictures", "Characters and places", "Clips", "Liked"] as const;
function LibraryPanel({ library, looks, onClose, add, name, fail }: { library: Library; looks: Look[]; onClose: () => void; add: (p: ShotPicture) => void; name: (n: string) => void; fail: (text: string) => void }) {
  const box = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [shelf, setShelf] = useState<(typeof SHELVES)[number]>("Pictures");
  const { busy, run, note } = useAct();
  useEffect(() => box.current?.showModal(), []);
  const upload = (files: File[]) => run(async (): Promise<Result> => {
    for (const f of files) {
      const r = await fetch(`/api/upload?library=${encodeURIComponent(f.name)}`, { method: "PUT", body: f });
      if (!r.ok) return { ok: false, error: `${f.name}: ${((await r.json().catch(() => ({}))) as { error?: string }).error ?? "the upload failed"}` };
    }
    return { ok: true };
  });
  const pictures = library.pictures.filter((p) => shelf !== "Liked" || p.liked);
  const clips = library.clips.filter((c) => shelf !== "Liked" || c.liked);
  const choosePicture = (p: LibraryPicture) => add({ fileKey: p.fileKey, name: p.name, use: p.source === "upload" ? "look" : "start" });
  const grid = "grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-5";
  return (
    <dialog ref={box} onClose={onClose} onClick={(e) => e.target === box.current && box.current?.close()} aria-label="Library" className="m-auto h-[min(44rem,94dvh)] w-[min(64rem,96vw)] overflow-hidden rounded-2xl border border-line bg-panel text-white backdrop:bg-black/75">
      <div className="flex h-full flex-col" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const f = [...e.dataTransfer.files]; if (f.length) upload(f); }}>
        <div className="flex items-center gap-2 border-b border-line p-2.5">
          <div role="tablist" aria-label="Library" className="flex min-w-0 flex-1 gap-0.5 overflow-x-auto [scrollbar-width:none]">{SHELVES.map((s) => <button key={s} role="tab" aria-selected={s === shelf} onClick={() => setShelf(s)} className={clsx("btn btn-quiet shrink-0", s === shelf && "!bg-white/10 !text-white")}>{s}</button>)}</div>
          <button className="btn btn-quiet" onClick={() => box.current?.close()} aria-label="Close"><X size={18} /></button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ""; if (f.length) upload(f); }} />
          <Note note={note} />
          {shelf === "Characters and places" ? (
            looks.length ? <ul className={grid}>{looks.map((l) => <li key={l.id}><button className="panel flex w-full items-center gap-2.5 p-2 text-left hover:border-white/30" onClick={() => name(l.name)}><Face a={l} /><span className="min-w-0"><span className="block truncate font-medium">{l.name}</span><span className="block text-xs text-mute">{l.locked ? (l.type === "character" ? "Character" : "Place") : "Not locked yet"}</span></span></button></li>)}</ul> : <p className="text-soft">This series has no characters yet.</p>
          ) : (
            <div className="space-y-6">
              {shelf !== "Clips" && (
                <ul className={grid}>
                  {shelf === "Pictures" && <li><button disabled={busy} onClick={() => input.current?.click()} className="grid h-full min-h-40 w-full place-content-center justify-items-center gap-2 rounded-[14px] border border-dashed border-white/25 text-soft hover:border-white/50 hover:text-white"><UploadSimple size={22} aria-hidden />{busy ? "Uploading" : "Upload pictures"}</button></li>}
                  {pictures.map((p) => <li key={p.id}><Still p={p} label={p.name} onUse={() => choosePicture(p)} />{shelf === "Pictures" && <Sure disabled={busy} onSure={() => run(() => removeUpload(p.id))}>Delete</Sure>}</li>)}
                </ul>
              )}
              {shelf !== "Pictures" && (
                <ul className={grid}>
                  {clips.map((c) => (
                    <li key={c.takeId} className="panel overflow-hidden">
                      <video src={c.video} poster={c.poster ?? undefined} muted loop playsInline preload="none" className="aspect-[4/5] w-full bg-raised object-cover" onPointerEnter={(e) => void e.currentTarget.play().catch(() => {})} onPointerLeave={(e) => e.currentTarget.pause()} />
                      <div className="p-2"><p className="truncate text-[0.8125rem]">{c.name}</p>
                        <button className="btn mt-1.5 w-full" disabled={busy} onClick={() => run(() => endOfClip(c.takeId), (r) => (r.picture ? add(r.picture) : fail("The last frame could not be read")))}>Continue it</button></div>
                    </li>
                  ))}
                </ul>
              )}
              {shelf === "Clips" && !clips.length && <p className="text-soft">Finished clips appear here.</p>}
              {shelf === "Liked" && !clips.length && !pictures.length && <p className="text-soft">Press the heart on a clip or a picture to keep it here.</p>}
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
