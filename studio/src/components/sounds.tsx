"use client";
import { UploadSimple } from "@phosphor-icons/react";
import clsx from "clsx";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { makeSound, removeSound, removeWork } from "@/lib/actions";
import type { SoundUse } from "@/lib/db/schema";
import { usd } from "@/lib/format";
import { EFFECT_USD, songPrice } from "@/lib/prices";
import { effectPrompt, placePrompt, themePrompt } from "@/lib/soundplan";
import type { WorkRow } from "@/lib/work";
import { Note, Sure, useAct } from "./ui";

type Asset = { id: string; seriesId: string; name: string; type: "character" | "location"; role: string; look: string };
type Item = { id: string; use: SoundUse; assetId: string | null; name: string; prompt: string; length: number; url: string };
const USES: { id: SoundUse; name: string; many: string; hint: string }[] = [
  { id: "place", name: "Place", many: "Places", hint: "The steady sound of a location, under every scene there" },
  { id: "effect", name: "Effect", many: "Effects", hint: "One sound, such as a heavy door or thunder" },
  { id: "theme", name: "Theme", many: "Themes", hint: "Music that returns with a character" },
  { id: "music", name: "Music", many: "Other music", hint: "Any other piece of music" },
];

/** Work that is on its way, or that stopped. */
export function WorkList({ work }: { work: WorkRow[] }) {
  const router = useRouter();
  const { busy, run, note } = useAct();
  const going = work.some((w) => w.state !== "failed");
  useEffect(() => {
    if (!going) return;
    const t = setInterval(() => router.refresh(), 4000);
    return () => clearInterval(t);
  }, [going, router]);
  if (!work.length) return null;
  return (
    <ul className="panel mt-3 divide-y divide-line px-4">
      {work.map((w) => (
        <li key={w.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
          <span className={clsx("size-2 shrink-0 rounded-full", w.state === "failed" ? "bg-bad" : w.note ? "bg-warn" : "animate-pulse bg-accent")} aria-hidden />
          <span className="min-w-0 flex-1"><span className="font-medium">{w.title}</span> <span className={w.state === "failed" ? "text-bad" : "text-soft"}>{w.note || (w.state === "waiting" ? "In line" : "Being made")}</span></span>
          {(w.state === "failed" || w.state === "waiting") && <button className="btn btn-quiet" disabled={busy} onClick={() => run(() => removeWork(w.id))}>Remove</button>}
        </li>
      ))}
      {note && <li className="py-2"><Note note={note} /></li>}
    </ul>
  );
}

export function SoundRoom({ series, assets, sounds, work, connected, paidOn }: { series: { id: string; title: string }[]; assets: Asset[]; sounds: Item[]; work: WorkRow[]; connected: string[]; paidOn: boolean }) {
  const { busy, run, note } = useAct();
  const [use, setUse] = useState<SoundUse>("place");
  const [seriesId, setSeries] = useState(series[0]?.id ?? "");
  const [assetId, setAsset] = useState("");
  const [name, setName] = useState("");
  const [typed, setTyped] = useState<string | null>(null);
  const [seconds, setSeconds] = useState<number | null>(null);
  const about = use === "place" || use === "theme";
  const choices = assets.filter((a) => a.seriesId === seriesId && a.type === (use === "place" ? "location" : "character"));
  const asset = about ? choices.find((a) => a.id === assetId) : undefined;
  const written = asset ? (use === "place" ? placePrompt(asset) : themePrompt(asset)) : "";
  const prompt = typed ?? written;
  const length = seconds ?? (use === "place" ? 60 : use === "effect" ? 5 : 60);
  const google = connected.includes("google");
  const musical = use === "theme" || use === "music";
  const price = musical ? songPrice(length, google) : EFFECT_USD;
  const service = musical && google ? "google" : "wavespeed";
  const title = name.trim() || asset?.name || "";
  const ready = title && prompt.trim().length > 4 && (!about || asset);
  const link = { seriesId: seriesId || null, assetId: asset?.id ?? null };

  const upload = (file: File) =>
    run(async () => {
      const q = new URLSearchParams({ sound: title || file.name, use, ...(link.seriesId ? { series: link.seriesId } : {}), ...(link.assetId ? { asset: link.assetId } : {}) });
      const r = await fetch(`/api/upload?${q}`, { method: "PUT", body: file });
      const body = (await r.json()) as { ok?: boolean; error?: string };
      return body.ok ? { ok: true, message: "Added" } : { ok: false, error: body.error ?? "The upload failed" };
    });

  return (
    <div className="max-w-5xl">
      <h1 className="text-2xl font-semibold tracking-tight">Sounds</h1>
      <p className="mt-1 max-w-prose text-soft">Made once, used in every episode. The editing room puts them in the right place by itself.</p>

      <form className="panel mt-5 p-4 sm:p-5" onSubmit={(e) => { e.preventDefault(); run(() => makeSound({ use, name: title, prompt, seconds: Math.round(length), ...link }), () => { setName(""); setTyped(null); }); }}>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Kind">
          {USES.map((u) => <button key={u.id} type="button" aria-pressed={use === u.id} onClick={() => { setUse(u.id); setAsset(""); setTyped(null); setSeconds(null); }} className={clsx("btn", use === u.id && "!bg-white !text-black")}>{u.name}</button>)}
        </div>
        <p className="mt-2 text-[0.8125rem] text-mute">{USES.find((u) => u.id === use)!.hint}</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {series.length > 1 && <label className="block"><span className="label">Series</span><select className="field" value={seriesId} onChange={(e) => { setSeries(e.target.value); setAsset(""); setTyped(null); }}>{series.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}</select></label>}
          {about && <label className="block"><span className="label">{use === "place" ? "Location" : "Character"}</span><select className="field" value={assetId} onChange={(e) => { setAsset(e.target.value); setTyped(null); }}><option value="">Choose</option>{choices.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>}
          <label className="block"><span className="label">Name</span><input className="field" maxLength={120} value={name} placeholder={asset?.name ?? (use === "effect" ? "Heavy door" : "Night drive")} onChange={(e) => setName(e.target.value)} /></label>
          <label className="block"><span className="label">Seconds</span><input type="number" className="field num" min={use === "effect" ? 1 : musical && google ? 45 : 5} max={use === "effect" ? 30 : 240} value={length} onChange={(e) => setSeconds(Number(e.target.value))} /></label>
        </div>
        <label className="mt-3 block"><span className="label">What we hear</span><textarea rows={4} className="field" value={prompt} placeholder={use === "effect" ? "A heavy oak door closes slowly in a stone hall." : "Slow cello and a low pulse, night city, dangerous and elegant."} onChange={(e) => setTyped(e.target.value)} onBlur={() => use === "effect" && typed && !typed.includes("no music") && setTyped(effectPrompt(typed))} /></label>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button className="btn btn-main" disabled={busy || !ready || !connected.includes(service)}>Make it, {price < 0.01 ? "under $0.01" : usd(price)}</button>
          <label className={clsx("btn cursor-pointer focus-within:outline-2 focus-within:outline-accent", about && !asset && "pointer-events-none opacity-50")}><UploadSimple size={16} aria-hidden /> Use my own file<input type="file" accept=".mp3,.wav,.m4a,audio/mpeg,audio/wav,audio/mp4" className="sr-only" disabled={busy || (about && !asset)} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) upload(f); }} /></label>
          <Note note={note} />
        </div>
        {!connected.includes(service) ? <p className="mt-2 text-[0.8125rem] text-mute"><Link href="/connections" className="underline underline-offset-2">Connect WaveSpeed</Link>{musical ? " or Google" : ""} to make sounds here. Your own files work without it.</p> : !paidOn && <p className="mt-2 text-[0.8125rem] text-warn">Paid services are switched off in <Link href="/costs" className="underline underline-offset-2">Costs</Link>, so it waits there until you switch them on.</p>}
      </form>

      <WorkList work={work} />
      {USES.map((u) => {
        const list = sounds.filter((s) => s.use === u.id);
        return list.length > 0 && (
          <section key={u.id} className="mt-7">
            <h2 className="font-semibold">{u.many} <span className="num font-normal text-mute">{list.length}</span></h2>
            <ul className="panel mt-2 divide-y divide-line px-4">
              {list.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                  <div className="min-w-40 flex-1"><p className="font-medium">{s.name} <span className="num font-normal text-mute">{Math.round(s.length)} s</span></p><p className="line-clamp-1 text-[0.8125rem] text-mute">{assets.find((a) => a.id === s.assetId)?.name ?? s.prompt}</p></div>
                  <audio controls preload="none" src={s.url} aria-label={s.name} className="h-9 w-full sm:w-72" />
                  <Sure disabled={busy} onSure={() => run(() => removeSound(s.id))}>Delete</Sure>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      {!sounds.length && !work.length && <p className="panel mt-3 px-5 py-10 text-center text-soft">No sounds yet.</p>}
    </div>
  );
}
