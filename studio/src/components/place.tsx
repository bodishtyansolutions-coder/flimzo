"use client";
import { Cube } from "@phosphor-icons/react";
import { useState } from "react";
import { buildPicture, setPlace } from "@/lib/actions";
import { LOCATION_VIEWS } from "@/lib/prompt";
import { EFFECTS, SETS, setIn, TIMES, WEATHERS, type Recipe, type SetId } from "@/lib/recipe";
import { Note, useAct } from "./ui";

type Place = Pick<Recipe, "set" | "time" | "weather" | "effects" | "seed">;

/** What Blender builds for a location, and its five pictures from there. */
export function PlaceBuilder({ id, name, look, saved, locked, installed, filled }: { id: string; name: string; look: string; saved: Partial<Recipe> | null; locked: boolean; installed: boolean; filled: string[] }) {
  const suggested = setIn(name) ?? setIn(look);
  const [v, setV] = useState<Place | null>(saved?.set ? { set: saved.set, time: saved.time ?? "night", weather: saved.weather ?? "clear", effects: saved.effects ?? [], seed: saved.seed ?? 1 } : null);
  const [now, setNow] = useState("");
  const { busy, run, note } = useAct();
  const left = LOCATION_VIEWS.filter((k) => !filled.includes(k));
  const choose = (next: Place | null) => { setV(next); run(() => setPlace(id, next)); };
  const build = () =>
    run(async () => {
      for (const [i, kind] of left.entries()) {
        setNow(`${kind}, ${i + 1} of ${left.length}`);
        const r = await buildPicture(id, kind);
        if (!r.ok) return r;
      }
      return { ok: true as const, message: "The pictures are ready" };
    }, () => setNow(""));
  return (
    <section aria-label="Blender" className="panel mt-6 p-4">
      <h2 className="flex items-center gap-2 font-semibold"><Cube size={18} aria-hidden /> Build it in Blender</h2>
      <p className="mt-1 max-w-prose text-[0.8125rem] text-mute">Free, on this computer. The same place from every side, so reverse shots match. Shots here without people are then filmed in Blender too.</p>
      {!installed ? <p className="mt-3 text-[0.8125rem] text-warn">Blender was not found on this computer.</p> : (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <select aria-label="What to build" className="field w-auto" disabled={locked || busy} value={v?.set ?? ""} onChange={(e) => choose(e.target.value ? { time: "night", weather: "clear", effects: [], seed: 1, ...v, set: e.target.value as SetId } : null)}>
            <option value="">Not in Blender</option>
            {SETS.map((s) => <option key={s.id} value={s.id}>{s.name}{s.id === suggested ? " (fits)" : ""}</option>)}
          </select>
          {v && (
            <>
              <select aria-label="Time" className="field w-auto capitalize" disabled={locked || busy} value={v.time} onChange={(e) => choose({ ...v, time: e.target.value as Place["time"] })}>{TIMES.map((t) => <option key={t}>{t}</option>)}</select>
              <select aria-label="Weather" className="field w-auto" disabled={locked || busy} value={v.weather} onChange={(e) => choose({ ...v, weather: e.target.value as Place["weather"] })}>{WEATHERS.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select>
              <label className="flex h-10 items-center gap-2 text-soft">Version <input type="number" min={1} max={9999} className="field num w-20" disabled={locked || busy} value={v.seed} onChange={(e) => setV({ ...v, seed: Math.min(9999, Math.max(1, Math.round(Number(e.target.value)) || 1)) })} onBlur={() => v.seed !== saved?.seed && choose(v)} /></label>
              <div className="flex w-full flex-wrap gap-1.5">{EFFECTS.filter((e) => e.id !== "shatter").map((e) => { const on = v.effects.includes(e.id); return <button key={e.id} type="button" aria-pressed={on} disabled={locked || busy} className={`btn ${on ? "!bg-white !text-black" : ""}`} onClick={() => choose({ ...v, effects: on ? v.effects.filter((x) => x !== e.id) : [...v.effects, e.id] })}>{e.name}</button>; })}</div>
              {!locked && left.length > 0 && <button className="btn btn-main" disabled={busy} onClick={build}>{busy && now ? `Building ${now}` : left.length === LOCATION_VIEWS.length ? "Make all five pictures" : `Make the missing ${left.length}`}</button>}
            </>
          )}
          <Note note={note} />
        </div>
      )}
    </section>
  );
}
