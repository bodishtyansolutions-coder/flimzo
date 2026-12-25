"use client";
import clsx from "clsx";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { startTest } from "@/lib/actions";
import type { Live, LiveShot } from "@/lib/live";
import { MODELS, priceOf } from "@/lib/models";
import { pictureCount } from "@/lib/prompt";
import type { Limits } from "@/lib/settings";
import { Shot, ShotSheet } from "./live";
import { usd } from "@/lib/format";
import { Note, useAct } from "./ui";

type Look = { id: string; name: string; type: "character" | "location"; kinds: string[] };

export function ModelTest({ assets, connected, limits, first }: { assets: Look[]; connected: string[]; limits: Limits; first: LiveShot[] }) {
  const [v, setV] = useState({ prompt: "", seconds: 5, ratio: "9:16" as "9:16" | "16:9" | "1:1", models: ["practice"], looks: [] as string[] });
  const [shots, setShots] = useState(first);
  const [open, setOpen] = useState<string | null>(null);
  const { busy, run, note } = useAct();
  const ask = useCallback(async () => {
    const r = await fetch("/api/live?only=test", { cache: "no-store" }).catch(() => null);
    if (r?.ok) setShots(((await r.json()) as Pick<Live, "shots">).shots);
  }, []);
  useEffect(() => {
    const t = setInterval(ask, 2000);
    return () => clearInterval(t);
  }, [ask]);

  const looks = assets.filter((a) => v.looks.includes(a.id));
  const price = (id: string) => {
    const m = MODELS.find((x) => x.id === id)!;
    return priceOf(m, v.seconds, pictureCount(looks, m.maxPictures));
  };
  const total = v.models.reduce((n, id) => n + price(id), 0);
  const flip = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  const batches = [...new Map(shots.map((s) => [s.batchId, s.batch]))];
  const current = shots.find((s) => s.id === open);

  return (
    <>
      <h1 className="text-xl font-semibold">Model test</h1>
      <p className="mt-1 max-w-prose text-soft">The same shot on several models, once each. Compare the picture, the face match, the time and the price before you choose.</p>
      <form className="panel mt-6 grid gap-6 p-4 sm:p-5 lg:grid-cols-2" onSubmit={(e) => { e.preventDefault(); run(() => startTest({ prompt: v.prompt, seconds: v.seconds, ratio: v.ratio, models: v.models, assetIds: v.looks }), () => void ask()); }}>
        <div className="space-y-4">
          <label className="block"><span className="label">The shot</span><textarea className="field min-h-32" rows={5} required minLength={5} value={v.prompt} onChange={(e) => setV({ ...v, prompt: e.target.value })} placeholder="Close-up, slow push in. Vlad turns from the window and almost smiles." /></label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block"><span className="label">Seconds</span><input className="field num" type="number" min={1} max={30} required value={v.seconds} onChange={(e) => setV({ ...v, seconds: Number(e.target.value) })} /></label>
            <label className="block"><span className="label">Shape</span><select className="field" value={v.ratio} onChange={(e) => setV({ ...v, ratio: e.target.value as typeof v.ratio })}><option value="9:16">Phone, 9:16</option><option value="16:9">Wide, 16:9</option><option value="1:1">Square</option></select></label>
          </div>
          <fieldset>
            <legend className="label">Locked characters and places</legend>
            {!assets.length ? <p className="text-[0.8125rem] text-mute">Nothing is locked yet. <Link href="/characters" className="underline underline-offset-2">Lock a character</Link> to test the face too.</p> : (
              <div className="flex flex-wrap gap-1.5">{assets.map((a) => <button key={a.id} type="button" aria-pressed={v.looks.includes(a.id)} disabled={!v.looks.includes(a.id) && v.looks.length >= 6} onClick={() => setV({ ...v, looks: flip(v.looks, a.id) })} className={clsx("btn", v.looks.includes(a.id) && "!bg-white !text-black")}>{a.name}</button>)}</div>
            )}
          </fieldset>
        </div>
        <fieldset>
          <legend className="label">Models</legend>
          <ul className="divide-y divide-line rounded-xl border border-line">
            {MODELS.filter((m) => m.id !== "blender").map((m) => {
              const ready = m.provider === "practice" || connected.includes(m.provider);
              return (
                <li key={m.id}><label className={clsx("flex items-start gap-3 p-3", ready ? "cursor-pointer" : "opacity-55")}>
                  <input type="checkbox" className="mt-1 size-4 accent-accent" disabled={!ready} checked={v.models.includes(m.id)} onChange={() => setV({ ...v, models: flip(v.models, m.id) })} />
                  <span className="min-w-0 flex-1"><span className="block font-medium">{m.name}</span><span className="block text-[0.8125rem] text-mute">{ready ? m.about : "Add its key in Connections first"}</span></span>
                  <span className="num">{m.usdPerSecond ? usd(price(m.id)) : "Free"}</span>
                </label></li>
              );
            })}
          </ul>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button className="btn btn-main" disabled={busy || !v.models.length || v.prompt.trim().length < 5}>{total ? `Start, about ${usd(total)}` : "Start, free"}</button>
            <Note note={note} />
          </div>
          {total > 0 && !limits.paidOn && <p className="mt-2 text-[0.8125rem] text-warn">Paid services are off, so these shots will wait. <Link href="/costs" className="underline underline-offset-2">Open Costs</Link></p>}
        </fieldset>
      </form>
      {batches.map(([id, title]) => (
        <section key={id} className="mt-7">
          <h2 className="truncate font-semibold">{title.replace(/^Test: /, "")}</h2>
          <ul className="mt-2.5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">{shots.filter((s) => s.batchId === id).map((s) => <li key={s.id}><Shot s={s} onOpen={() => setOpen(s.id)} /></li>)}</ul>
        </section>
      ))}
      {current && <ShotSheet key={current.id} s={current} faceMin={limits.faceMin} onClose={() => setOpen(null)} ask={ask} />}
    </>
  );
}
