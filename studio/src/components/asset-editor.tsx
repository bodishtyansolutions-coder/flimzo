"use client";
import { LockSimple, LockSimpleOpen, MagicWand, Trash, UploadSimple } from "@phosphor-icons/react";
import clsx from "clsx";
import { useRef, useState } from "react";
import { drawPicture, lockAsset, removePicture, saveAsset, unlockAsset, type Result } from "@/lib/actions";
import { CHARACTER_VIEWS, LOCATION_VIEWS } from "@/lib/prompt";
import { Field, Note, Sure, useAct } from "./ui";

type Asset = { id: string; type: "character" | "location"; name: string; role: string; look: string; lighting: string; voice: string; voiceUrl: string | null; locked: boolean };
type Picture = { id: string; kind: string; url: string; face: boolean; match: number | null; different: boolean };

async function upload(assetId: string, kind: string, file: File): Promise<Result> {
  const r = await fetch(`/api/upload?asset=${assetId}&kind=${encodeURIComponent(kind)}`, { method: "PUT", body: file });
  const body = (await r.json().catch(() => ({}))) as { error?: string };
  return r.ok ? { ok: true } : { ok: false, error: body.error ?? `The upload failed (${r.status})` };
}

export function AssetEditor({ asset: a, images, canDraw }: { asset: Asset; images: Picture[]; canDraw: boolean }) {
  const [v, setV] = useState({ name: a.name, role: a.role, look: a.look, lighting: a.lighting, voice: a.voice });
  const save = useAct();
  const locker = useAct();
  const voice = useAct();
  const voiceInput = useRef<HTMLInputElement>(null);
  const person = a.type === "character";
  const set = (k: keyof typeof v) => (value: string) => setV((x) => ({ ...x, [k]: value }));
  const changed = (Object.keys(v) as (keyof typeof v)[]).some((k) => v[k] !== a[k]);
  const views: readonly string[] = person ? CHARACTER_VIEWS : LOCATION_VIEWS;

  return (
    <>
      <header className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="text-xl font-semibold">{a.name}</h1>
        {a.locked && <span className="flex items-center gap-1.5 text-good"><LockSimple size={16} weight="fill" aria-hidden /> Locked</span>}
        <div className="ml-auto flex items-center gap-3">
          <Note note={locker.note} />
          {a.locked ? (
            <button className="btn" disabled={locker.busy} onClick={() => locker.run(() => unlockAsset(a.id))}><LockSimpleOpen size={17} aria-hidden /> Unlock</button>
          ) : (
            <button className="btn btn-main" disabled={locker.busy || changed} title={changed ? "Save the description first" : undefined} onClick={() => locker.run(() => lockAsset(a.id))}><LockSimple size={17} aria-hidden /> Lock the look</button>
          )}
        </div>
      </header>

      <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_20rem]">
        <section aria-label="Pictures">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {views.map((kind) => <View key={kind} kind={kind} asset={a} pictures={images.filter((i) => i.kind === kind)} canDraw={canDraw} />)}
          </div>
          <p className="mt-3 max-w-prose text-[0.8125rem] text-mute">
            {person ? "The front picture sets the face. The number on the others shows how close they are to it: 100 is identical, under 36 counts as a different person." : "The wide picture sets the place. The other angles keep reverse shots matching."}
            {!canDraw && " Connect Meta to make pictures here, or upload your own."}
          </p>
        </section>

        <section aria-label="Description">
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save.run(() => saveAsset(a.id, v), undefined, "Saved"); }}>
            <Field label="Name" value={v.name} onChange={set("name")} disabled={a.locked} />
            {person && <Field label="Role" value={v.role} onChange={set("role")} rows={2} disabled={a.locked} />}
            <Field label={person ? "How they look and behave" : "How it looks"} value={v.look} onChange={set("look")} rows={5} disabled={a.locked} placeholder={person ? "Age, build, hair, eyes, clothes" : "Size, materials, furniture, windows"} />
            {person ? <Field label="Voice" value={v.voice} onChange={set("voice")} disabled={a.locked} placeholder="Low, calm, slight accent" /> : <Field label="Light" value={v.lighting} onChange={set("lighting")} rows={3} disabled={a.locked} placeholder="Where it comes from, its colour" />}
            {!a.locked && <button className="btn" disabled={save.busy || !changed}>Save</button>}
            <Note note={save.note} />
          </form>
          {person && (
            <div className="mt-6 border-t border-line pt-5">
              <p className="label">Voice sample, 2 to 15 seconds</p>
              {a.voiceUrl && <audio controls src={a.voiceUrl} className="mb-2 w-full" />}
              <input ref={voiceInput} type="file" accept="audio/mpeg,audio/wav" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) voice.run(() => upload(a.id, "voice", f)); }} />
              {!a.locked && <button className="btn" disabled={voice.busy} onClick={() => voiceInput.current?.click()}><UploadSimple size={16} aria-hidden /> {a.voiceUrl ? "Replace" : "Upload"}</button>}
              <p className="mt-2 text-xs text-mute">Only use a voice you have permission to use.</p>
              <Note note={voice.note} />
            </div>
          )}
        </section>
      </div>
    </>
  );
}

function View({ kind, asset, pictures, canDraw }: { kind: string; asset: Asset; pictures: Picture[]; canDraw: boolean }) {
  const { busy, run, note } = useAct();
  const input = useRef<HTMLInputElement>(null);
  const [extra, setExtra] = useState("");
  const [drawing, setDrawing] = useState(false);
  return (
    <article className="panel flex flex-col p-2.5">
      <h2 className="px-1 pb-2 font-medium">{kind}</h2>
      {pictures.map((p) => (
        <figure key={p.id} className={clsx("relative mb-2 overflow-hidden rounded-lg", p.different && "ring-2 ring-bad")}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={p.url} alt={`${asset.name}, ${kind.toLowerCase()}`} className={clsx("w-full object-cover", asset.type === "character" ? "aspect-[3/4] object-top" : "aspect-[4/3]")} />
          <figcaption className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/85 to-transparent px-2 pb-1 pt-6 text-xs">
            <span className={clsx("num", p.different && "font-semibold text-bad")}>
              {p.match !== null ? `Face match ${Math.max(0, Math.round(p.match * 100))}` : asset.type === "character" && !p.face ? "No face found" : ""}
            </span>
            {!asset.locked && <Sure disabled={busy} onSure={() => run(() => removePicture(p.id))}><Trash size={16} aria-label="Remove picture" /></Sure>}
          </figcaption>
        </figure>
      ))}
      {!pictures.length && <div className="mb-2 grid aspect-[4/3] place-items-center rounded-lg border border-dashed border-white/15 text-mute">{busy ? "Working" : "Empty"}</div>}
      {!asset.locked && (
        <div className="mt-auto space-y-2">
          <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) run(() => upload(asset.id, kind, f)); }} />
          {drawing && <textarea aria-label={`Extra wishes for the ${kind.toLowerCase()} picture`} className="field text-[0.8125rem]" rows={2} placeholder="Anything special? (optional)" value={extra} onChange={(e) => setExtra(e.target.value)} />}
          <div className="flex flex-wrap gap-1.5">
            <button className="btn flex-1" disabled={busy} onClick={() => input.current?.click()}><UploadSimple size={16} aria-hidden /> Upload</button>
            {canDraw && <button className="btn flex-1" disabled={busy} onClick={() => (drawing ? run(() => drawPicture(asset.id, kind, extra), () => setDrawing(false)) : setDrawing(true))}><MagicWand size={16} aria-hidden /> {busy ? "Making" : drawing ? "Make, $0.01" : "Make"}</button>}
          </div>
          <Note note={note} />
        </div>
      )}
    </article>
  );
}
