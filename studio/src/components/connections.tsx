"use client";
import { ArrowSquareOut, CheckCircle, WarningCircle } from "@phosphor-icons/react";
import { useState } from "react";
import { removeKey, saveKey, testKey } from "@/lib/actions";
import { Note, Sure, useAct } from "./ui";

export function ConnectionRow({ provider: p, saved }: { provider: { id: string; name: string; use: string; page: string }; saved: { hint: string; status: string; message: string } | null }) {
  const [key, setKey] = useState("");
  const [open, setOpen] = useState(false);
  const { busy, run, note } = useAct();
  const editing = open || !saved;
  return (
    <section className="p-4 sm:p-5" aria-label={p.name}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1 basis-56">
          <h3 className="font-semibold">{p.name}</h3>
          <p className="text-[0.8125rem] text-mute">{p.use}</p>
        </div>
        {saved && (
          <p className="flex items-center gap-1.5 text-[0.8125rem]">
            {saved.status === "ok" ? <CheckCircle size={18} weight="fill" className="text-good" aria-hidden /> : <WarningCircle size={18} weight="fill" className="text-warn" aria-hidden />}
            {saved.status === "ok" ? "Connected" : "Not working"} <span className="text-mute">ends in {saved.hint}</span>
          </p>
        )}
        {saved && !open && (
          <div className="flex">
            <button className="btn btn-quiet" disabled={busy} onClick={() => run(() => testKey(p.id), undefined, "Working")}>{busy ? "Testing" : "Test"}</button>
            <button className="btn btn-quiet" onClick={() => setOpen(true)}>Replace</button>
            <Sure disabled={busy} onSure={() => run(() => removeKey(p.id))}>Remove</Sure>
          </div>
        )}
      </div>
      {editing && (
        <form className="mt-3 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); run(() => saveKey(p.id, key), () => { setKey(""); setOpen(false); }, "Connected"); }}>
          <input type="password" autoComplete="off" spellCheck={false} aria-label={`${p.name} key`} placeholder="Paste the key" value={key} onChange={(e) => setKey(e.target.value)} className="field min-w-0 flex-1 basis-60" />
          <button className="btn btn-main" disabled={busy || !key.trim()}>{busy ? "Testing" : "Save and test"}</button>
          <a className="btn btn-quiet" href={p.page} target="_blank" rel="noreferrer">Get a key <ArrowSquareOut size={15} aria-hidden /></a>
        </form>
      )}
      <div className="mt-1.5"><Note note={note ?? (saved?.message ? { ok: saved.status === "ok", text: saved.message } : null)} /></div>
    </section>
  );
}
