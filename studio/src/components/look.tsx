"use client";
import { ArrowsOutCardinal, Camera, FilmSlate, FrameCorners, Lightbulb, Palette as PaletteIcon, Plus, Trash, UploadSimple, X } from "@phosphor-icons/react";
import clsx from "clsx";
import { createContext, use, useEffect, useRef, useState } from "react";
import { removePreset, savePreset } from "@/lib/actions";
import { colorName, LIGHTINGS, lightWords, mergeDirection, MOVES, optionsOf, PALETTES, pick, summary, type Direction, type Light, type Lighting, type ListKey, type Palette } from "@/lib/direction";
import { LitHead, Place, Sketch, Swatches } from "./sketch";
import { Note, Sure, useAct } from "./ui";

export type Presets = { palettes: Palette[]; lightings: Lighting[] };
const Own = createContext<Presets>({ palettes: [], lightings: [] });
/** Your saved palettes and light setups, for every look panel below it. */
export const PresetsProvider = Own.Provider;

type Tab = "film" | "shot" | "move" | "camera" | "palette" | "lighting";
const TABS: { id: Tab; label: string; icon: typeof Camera; keys: (ListKey | "palette" | "lighting")[]; shotOnly?: boolean }[] = [
  { id: "film", label: "Film", icon: FilmSlate, keys: ["genre", "era", "tempo", "sound"] },
  { id: "shot", label: "Framing", icon: FrameCorners, keys: ["frame", "angle", "speed"], shotOnly: true },
  { id: "move", label: "Movement", icon: ArrowsOutCardinal, keys: ["move"], shotOnly: true },
  { id: "camera", label: "Camera", icon: Camera, keys: ["camera", "lens", "focal", "aperture"] },
  { id: "palette", label: "Colour", icon: PaletteIcon, keys: ["palette"] },
  { id: "lighting", label: "Light", icon: Lightbulb, keys: ["lighting"] },
];
const TITLES: Partial<Record<ListKey, [string, string]>> = {
  genre: ["Genre", "How the story is filmed"], era: ["Time it is set in", "Clothes, objects and rooms"], tempo: ["Tempo", "How often the picture cuts"], sound: ["Sound", "What the clip comes with"],
  frame: ["Framing", "How much of them we see"], angle: ["Angle", "Where we look from"], speed: ["Speed", "How time runs"],
  camera: ["Camera", "What it was shot on"], lens: ["Lens", "Its character"], focal: ["Length", "Wide or long"], aperture: ["Focus", "How much is sharp"],
};

type Props = { value: Direction; onChange: (d: Direction) => void; from?: { name: string; direction: Direction }; scope: "shot" | "scene"; ratio?: string; disabled?: boolean };

/** One button per group of choices. Everything reads Auto until something is chosen. */
export function LookBar(p: Props) {
  const [open, setOpen] = useState<Tab | null>(null);
  return (
    <>
      <ul className="flex flex-wrap gap-1.5" aria-label="Look">
        {TABS.filter((t) => p.scope === "shot" || !t.shotOnly).map((t) => {
          const mine = summary(p.value, t.keys);
          const given = summary(p.from?.direction ?? {}, t.keys.filter((k) => !p.value[k]));
          const palette = t.id === "palette" ? p.value.palette ?? p.from?.direction.palette : undefined;
          return (
            <li key={t.id} className="min-w-0">
              <button type="button" disabled={p.disabled} onClick={() => setOpen(t.id)} className={clsx("flex h-12 max-w-56 items-center gap-2.5 rounded-[10px] border px-3 text-left transition-colors hover:border-white/30", mine.length ? "border-accent/70 bg-accent/10" : "border-line bg-raised")}>
                <t.icon size={18} weight={mine.length ? "fill" : "regular"} className={clsx("shrink-0", !mine.length && "text-soft")} aria-hidden />
                <span className="min-w-0">
                  <span className="block text-xs leading-tight text-mute">{t.label}</span>
                  <span className="block truncate font-medium leading-tight">{mine.length ? mine.join(", ") : given.length ? <span className="text-soft">{given.join(", ")}</span> : "Auto"}</span>
                </span>
                {palette && <Swatches p={palette} className="h-5 w-10 shrink-0 rounded" />}
              </button>
            </li>
          );
        })}
      </ul>
      {open && <LookPanel {...p} first={open} onClose={() => setOpen(null)} />}
    </>
  );
}

function LookPanel({ value, onChange, from, scope, ratio, first, onClose }: Props & { first: Tab; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  const [tab, setTab] = useState(first);
  useEffect(() => box.current?.showModal(), []);
  const tabs = TABS.filter((t) => scope === "shot" || !t.shotOnly);
  const now = tabs.find((t) => t.id === tab)!;
  const set = (more: Direction) => onChange({ ...value, ...more });
  const drop = (keys: (keyof Direction)[]) => onChange(Object.fromEntries(Object.entries(value).filter(([k]) => !keys.includes(k as keyof Direction))));
  const all = mergeDirection(from?.direction, value);
  return (
    <dialog ref={box} onClose={onClose} onClick={(e) => e.target === box.current && box.current?.close()} aria-label="Look" className="m-auto h-[min(46rem,94dvh)] w-[min(72rem,96vw)] overflow-hidden rounded-2xl border border-line bg-panel text-white backdrop:bg-black/75">
      <div className="flex h-full flex-col">
        <div className="flex items-center gap-2 border-b border-line p-2.5">
          <div role="tablist" aria-label="Look" className="flex min-w-0 flex-1 gap-0.5 overflow-x-auto [scrollbar-width:none]">
            {tabs.map((t) => (
              <button key={t.id} role="tab" ref={t.id === tab ? (el) => el?.scrollIntoView({ block: "nearest", inline: "center" }) : undefined} aria-selected={t.id === tab} onClick={() => setTab(t.id)} className={clsx("btn btn-quiet shrink-0", t.id === tab && "!bg-white/10 !text-white")}>
                <t.icon size={16} weight={t.id === tab ? "fill" : "regular"} aria-hidden /> {t.label}
                {t.keys.some((k) => value[k]) && <span className="size-1.5 rounded-full bg-accent" role="img" aria-label="Chosen" />}
              </button>
            ))}
          </div>
          <button className="btn btn-quiet" disabled={!now.keys.some((k) => value[k])} onClick={() => drop(now.keys)}>Back to Auto</button>
          <button className="btn btn-quiet" onClick={() => box.current?.close()} aria-label="Close"><X size={18} /></button>
        </div>
        <div className="flex min-h-0 flex-1">
          <aside className="hidden w-60 shrink-0 flex-col gap-3 border-r border-line p-4 md:flex">
            <Sketch d={all} ratio={ratio} className="mx-auto max-h-[60%] w-full rounded-lg" />
            <p className="text-xs text-mute">A rough sketch of light, colour, framing and movement. Not the final picture.</p>
          </aside>
          <div key={tab} role="tabpanel" className="min-w-0 flex-1 space-y-6 overflow-y-auto p-4 sm:p-5">
            {tab === "palette" ? <Palettes value={value.palette} given={from?.direction.palette && `${from.name}: ${from.direction.palette.name}`} set={(palette) => (palette ? set({ palette }) : drop(["palette"]))} />
              : tab === "lighting" ? <Lights value={value.lighting} given={from?.direction.lighting && `${from.name}: ${from.direction.lighting.name}`} set={(lighting) => (lighting ? set({ lighting }) : drop(["lighting"]))} />
              : tab === "move" ? <Moves value={value.move} set={(move) => (move ? set({ move }) : drop(["move"]))} />
              : (now.keys as ListKey[]).map((k) => <Choices key={k} k={k} value={value[k]} given={pick(k, from?.direction[k]) && `${from!.name}: ${pick(k, from!.direction[k])!.name}`} set={(id) => (id ? set({ [k]: id }) : drop([k]))} />)}
          </div>
        </div>
      </div>
    </dialog>
  );
}

const card = (on: boolean) => clsx("block w-full rounded-[10px] border text-left transition-colors", on ? "border-white bg-white/10" : "border-line bg-raised hover:border-white/30");

function Choices({ k, value, given, set }: { k: ListKey; value?: string; given?: string; set: (id: string | null) => void }) {
  const [title, hint] = TITLES[k]!;
  return (
    <fieldset>
      <legend className="mb-2"><span className="font-semibold">{title}</span> <span className="ml-1 text-mute">{hint}</span></legend>
      <div className="grid grid-cols-2 gap-1.5 lg:grid-cols-4">
        <button type="button" aria-pressed={!value} onClick={() => set(null)} className={clsx(card(!value), "px-3 py-2")}><span className="block font-medium">Auto</span><span className="block truncate text-xs text-mute">{given ?? "Follows the scene"}</span></button>
        {optionsOf(k).map((x) => <button type="button" key={x.id} aria-pressed={value === x.id} onClick={() => set(x.id)} className={clsx(card(value === x.id), "px-3 py-2")}><span className="block font-medium">{x.name}</span><span className="block truncate text-xs text-mute">{x.about}</span></button>)}
      </div>
    </fieldset>
  );
}

function Moves({ value, set }: { value?: string; set: (id: string | null) => void }) {
  return (
    <>
      <button type="button" aria-pressed={!value} onClick={() => set(null)} className={clsx(card(!value), "px-3 py-2")}><span className="font-medium">Auto</span> <span className="text-mute">The camera follows the scene</span></button>
      {[...new Set(MOVES.map((m) => m.group))].map((g) => (
        <fieldset key={g}>
          <legend className="mb-2 font-semibold">{g}</legend>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-5">
            {MOVES.filter((m) => m.group === g).map((m) => (
              <button type="button" key={m.id} aria-pressed={value === m.id} onClick={() => set(m.id)} className={clsx(card(value === m.id), "overflow-hidden")}>
                <Sketch d={{ move: m.id }} ratio="4:3" play />
                <span className="block px-2.5 py-1.5"><span className="block truncate font-medium">{m.name}</span><span className="block truncate text-xs text-mute">{m.about}</span></span>
              </button>
            ))}
          </div>
        </fieldset>
      ))}
    </>
  );
}

// ── Colour ─────────────────────────────────────────────────
/** The five colours that matter most in a picture: dark to light, then the strongest one. */
async function coloursOf(file: File): Promise<string[]> {
  const bitmap = await createImageBitmap(file, { resizeWidth: 64, resizeHeight: 64 });
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(bitmap, 0, 0, 64, 64);
  const { data } = ctx.getImageData(0, 0, 64, 64);
  const dots = Array.from({ length: 4096 }, (_, i) => [data[i * 4], data[i * 4 + 1], data[i * 4 + 2]]);
  const bright = (c: number[]) => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
  const strong = (c: number[]) => Math.max(...c) - Math.min(...c);
  const sorted = [...dots].sort((a, b) => bright(a) - bright(b));
  let mid = [0.04, 0.3, 0.6, 0.96].map((q) => sorted[Math.floor(q * 4095)]);
  mid.push([...dots].sort((a, b) => strong(b) - strong(a))[40]);
  for (let round = 0; round < 10; round++) {
    const sums = mid.map(() => [0, 0, 0, 0]);
    for (const p of dots) {
      const far = mid.map((c) => (c[0] - p[0]) ** 2 + (c[1] - p[1]) ** 2 + (c[2] - p[2]) ** 2);
      const s = sums[far.indexOf(Math.min(...far))];
      p.forEach((v, i) => (s[i] += v));
      s[3]++;
    }
    mid = mid.map((c, i) => (sums[i][3] ? sums[i].slice(0, 3).map((v) => v / sums[i][3]) : c));
  }
  const accent = mid.reduce((a, b) => (strong(b) > strong(a) ? b : a));
  return [...mid.filter((c) => c !== accent).sort((a, b) => bright(a) - bright(b)), accent].map((c) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`);
}

const SLOTS = ["Shadows", "Dark", "Middle", "Highlights", "Accent"];
function Palettes({ value, given, set }: { value?: Palette; given?: string; set: (p: Palette | null) => void }) {
  const own = use(Own).palettes;
  const input = useRef<HTMLInputElement>(null);
  const { busy, run, note, setNote } = useAct();
  const saved = own.some((p) => p.id === value?.id);
  const base = value?.colors.length === 5 ? value.colors : PALETTES[0].colors;
  const Card = ({ p }: { p: Palette }) => (
    <button type="button" aria-pressed={value?.id === p.id} onClick={() => set({ id: p.id, name: p.name, colors: p.colors })} className={clsx(card(value?.id === p.id), "overflow-hidden")}>
      <Place colors={p.colors} className="block h-20 w-full" /><Swatches p={p} className="h-4" />
      <span className="block truncate px-2.5 py-1.5 font-medium">{p.name}</span>
    </button>
  );
  return (
    <>
      <section className="rounded-xl border border-line p-3.5">
        <div className="flex flex-wrap items-end gap-3">
          {SLOTS.map((s, i) => (
            <label key={s} className="text-xs text-mute"><span className="mb-1 block">{s}</span><input type="color" aria-label={s} value={base[i]} onChange={(e) => set({ id: "own", name: value?.id === "own" ? value.name : "My palette", colors: base.map((c, j) => (j === i ? e.target.value : c)) })} className="h-9 w-14 cursor-pointer rounded-md border border-line bg-transparent p-0.5" /></label>
          ))}
          <input ref={input} type="file" accept="image/*" hidden onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            try { set({ id: "own", name: f.name.replace(/\.[^.]+$/, "").slice(0, 60) || "My palette", colors: await coloursOf(f) }); setNote(null); } catch { setNote({ ok: false, text: "This picture can't be read. Use JPG, PNG or WebP." }); }
          }} />
          <button type="button" className="btn" onClick={() => input.current?.click()}><UploadSimple size={16} aria-hidden /> Take colours from a picture</button>
        </div>
        {value && (value.id === "own" || saved) && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {value.id === "own" ? <><input aria-label="Name" className="field w-52" maxLength={60} value={value.name} onChange={(e) => set({ ...value, name: e.target.value })} /><button type="button" className="btn" disabled={busy || !value.name.trim()} onClick={() => run(() => savePreset("palette", value), (r) => set({ ...value, id: r.id! }), "Saved")}>Keep this palette</button></> : <Sure disabled={busy} onSure={() => run(() => removePreset(value.id), () => set({ ...value, id: "own" }))}><Trash size={15} aria-hidden /> Delete {value.name}</Sure>}
          </div>
        )}
        <Note note={note} />
        {value?.id === "own" && <p className="mt-2 text-xs text-mute">Sent as: {[...new Set(value.colors.map(colorName))].join(", ")}</p>}
      </section>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        <button type="button" aria-pressed={!value} onClick={() => set(null)} className={clsx(card(!value), "min-h-24 px-3 py-2")}><span className="block font-medium">Auto</span><span className="block text-xs text-mute">{given ?? "Follows the scene"}</span></button>
        {own.map((p) => <Card key={p.id} p={p} />)}
        {PALETTES.map((p) => <Card key={p.id} p={p} />)}
      </div>
    </>
  );
}

// ── Light ──────────────────────────────────────────────────
const HEIGHTS: { id: Light["height"]; label: string }[] = [{ id: "low", label: "Below" }, { id: "eye", label: "Face" }, { id: "high", label: "High" }, { id: "top", label: "Overhead" }];

function Lights({ value, given, set }: { value?: Lighting; given?: string; set: (l: Lighting | null) => void }) {
  const own = use(Own).lightings;
  const { busy, run, note } = useAct();
  const [at, setAt] = useState(0);
  const saved = own.some((l) => l.id === value?.id);
  const change = (lights: Light[]) => set({ id: "own", name: value?.id === "own" ? value.name : "My light", lights });
  const now = value?.lights[Math.min(at, value.lights.length - 1)];
  const index = value && now ? value.lights.indexOf(now) : 0;
  const edit = (more: Partial<Light>) => value && change(value.lights.map((l, i) => (i === index ? { ...l, ...more } : l)));
  const Card = ({ l, about }: { l: Lighting; about?: string }) => (
    <button type="button" aria-pressed={value?.id === l.id} onClick={() => { setAt(0); set({ id: l.id, name: l.name, lights: l.lights }); }} className={clsx(card(value?.id === l.id), "overflow-hidden")}>
      <LitHead lights={l.lights} className="h-28 w-full" />
      <span className="block px-2.5 py-1.5"><span className="block truncate font-medium">{l.name}</span>{about && <span className="block truncate text-xs text-mute">{about}</span>}</span>
    </button>
  );
  return (
    <>
      {value && now ? (
        <section className="grid gap-5 rounded-xl border border-line p-3.5 sm:grid-cols-[11rem_1fr]">
          <Plan lights={value.lights} at={index} pick={setAt} turn={(i, angle) => { setAt(i); change(value.lights.map((l, j) => (j === i ? { ...l, angle } : l))); }} />
          <div className="min-w-0 space-y-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {value.lights.map((l, i) => <button type="button" key={i} aria-pressed={i === index} onClick={() => setAt(i)} className={clsx("btn btn-quiet", i === index && "!bg-white/10 !text-white")}><span className="size-3 rounded-full" style={{ background: l.color }} aria-hidden /> Light {i + 1}</button>)}
              {value.lights.length < 4 && <button type="button" className="btn btn-quiet" onClick={() => { setAt(value.lights.length); change([...value.lights, { angle: 90, height: "eye", color: "#ffd9a8", power: 50, soft: 50 }]); }}><Plus size={14} aria-hidden /> Light</button>}
              {value.lights.length > 1 && <button type="button" className="btn btn-quiet" onClick={() => { setAt(0); change(value.lights.filter((_, i) => i !== index)); }}><Trash size={14} aria-hidden /> Remove</button>}
            </div>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
              <label className="flex items-center gap-2 text-soft">Colour <input type="color" value={now.color} onChange={(e) => edit({ color: e.target.value })} className="h-9 w-12 cursor-pointer rounded-md border border-line bg-transparent p-0.5" /></label>
              <div role="group" aria-label="Height" className="flex rounded-[9px] bg-white/5 p-0.5">{HEIGHTS.map((h) => <button type="button" key={h.id} aria-pressed={now.height === h.id} onClick={() => edit({ height: h.id })} className={clsx("h-8 rounded-lg px-2.5 text-[0.8125rem]", now.height === h.id ? "bg-white text-black" : "text-soft hover:text-white")}>{h.label}</button>)}</div>
            </div>
            <Slide label="Strength" value={now.power} set={(power) => edit({ power })} />
            <Slide label="Softness" value={now.soft} set={(soft) => edit({ soft })} />
            {value.id === "own" ? <p className="text-xs text-mute">Sent as: {value.lights.map(lightWords).join("; ")}</p> : <p className="text-xs text-mute">Move a light to make your own version.</p>}
            <div className="flex flex-wrap items-center gap-2">
              {value.id === "own" && <><input aria-label="Name" className="field w-52" maxLength={60} value={value.name} onChange={(e) => set({ ...value, name: e.target.value })} /><button type="button" className="btn" disabled={busy || !value.name.trim()} onClick={() => run(() => savePreset("lighting", value), (r) => set({ ...value, id: r.id! }), "Saved")}>Keep this light</button></>}
              {saved && <Sure disabled={busy} onSure={() => run(() => removePreset(value.id), () => set({ ...value, id: "own" }))}><Trash size={15} aria-hidden /> Delete {value.name}</Sure>}
              <Note note={note} />
            </div>
          </div>
        </section>
      ) : <p className="text-soft">Pick a light to start from, then move the lamps around the person.</p>}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        <button type="button" aria-pressed={!value} onClick={() => set(null)} className={clsx(card(!value), "min-h-24 px-3 py-2")}><span className="block font-medium">Auto</span><span className="block text-xs text-mute">{given ?? "Follows the scene"}</span></button>
        {own.map((l) => <Card key={l.id} l={l} />)}
        {LIGHTINGS.map((l) => <Card key={l.id} l={l} about={l.about} />)}
      </div>
    </>
  );
}

function Slide({ label, value, set }: { label: string; value: number; set: (v: number) => void }) {
  return <label className="grid grid-cols-[4.5rem_1fr_2rem] items-center gap-3 text-soft">{label}<input type="range" min={0} max={100} value={value} onChange={(e) => set(Number(e.target.value))} className="accent-accent" /><span className="num text-right text-mute">{value}</span></label>;
}

/** The set seen from above: the person in the middle, the camera below, lamps on the circle. Drag, or use the arrow keys. */
function Plan({ lights, at, pick: choose, turn }: { lights: Light[]; at: number; pick: (i: number) => void; turn: (i: number, angle: number) => void }) {
  const svg = useRef<SVGSVGElement>(null);
  const drag = (i: number) => (e: React.PointerEvent) => {
    if (!e.buttons || !svg.current) return;
    const r = svg.current.getBoundingClientRect();
    turn(i, Math.round((Math.atan2(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2) * 180) / Math.PI));
  };
  return (
    <svg ref={svg} viewBox="-100 -100 200 200" className="mx-auto w-full max-w-44 touch-none select-none" role="group" aria-label="Lamps seen from above">
      <circle r="70" fill="none" stroke="rgb(255 255 255 / 0.18)" strokeDasharray="3 5" />
      <ellipse rx="20" ry="10" fill="rgb(255 255 255 / 0.25)" /><circle r="9" fill="rgb(255 255 255 / 0.6)" />
      <path d="M-9 84h18v12H-9zM-5 84l-4-7H9l-4 7z" fill="rgb(255 255 255 / 0.4)" />
      {lights.map((l, i) => {
        const a = (l.angle * Math.PI) / 180;
        const [x, y] = [Math.sin(a) * 70, Math.cos(a) * 70];
        return (
          <g key={i}>
            <path d={`M${x} ${y}L${-y * 0.16} ${x * 0.16}L${y * 0.16} ${-x * 0.16}z`} fill={l.color} opacity={0.08 + (l.power / 100) * 0.3} />
            <circle cx={x} cy={y} r="11" fill={l.color} stroke={i === at ? "#fff" : "#000"} strokeWidth="3" tabIndex={0} role="slider" aria-label={`Light ${i + 1}, direction`} aria-valuemin={-180} aria-valuemax={180} aria-valuenow={l.angle} className="cursor-grab"
              onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); choose(i); }} onPointerMove={drag(i)}
              onKeyDown={(e) => { const by = { ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5 }[e.key]; if (by) { e.preventDefault(); turn(i, ((l.angle + by + 540) % 360) - 180); } }} />
          </g>
        );
      })}
    </svg>
  );
}
