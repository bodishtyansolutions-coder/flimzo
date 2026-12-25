"use client";
import { useState } from "react";
import { saveComfy } from "@/lib/actions";
import type { Comfy as Saved } from "@/lib/comfy";
import { Field, Note, Sure, useAct } from "./ui";

export function Comfy({ saved, connected }: { saved: Saved | null; connected: boolean }) {
  const [v, setV] = useState<Saved>(saved ?? { name: "", endpoint: "", usdPerSecond: 0.00031, workflow: "" });
  const { busy, run, note } = useAct();
  return (
    <details className="panel mt-3 p-4 sm:p-5">
      <summary className="cursor-pointer font-semibold">ComfyUI on RunPod <span className="font-normal text-mute">{saved ? saved.name : "not set up"}</span></summary>
      <p className="mt-2 max-w-prose text-[0.8125rem] text-mute">For open models on a rented card. Make a serverless endpoint from the ComfyUI template at RunPod, then add it here. It costs money only while it works, and nothing is rented by saving this. {!connected && "Connect RunPod above first."}</p>
      <form className="mt-3 space-y-3" onSubmit={(e) => { e.preventDefault(); run(() => saveComfy(v), undefined, "Saved"); }}>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Name" value={v.name} onChange={(name) => setV({ ...v, name })} placeholder="LTX on a 4090" />
          <Field label="Endpoint ID" value={v.endpoint} onChange={(endpoint) => setV({ ...v, endpoint })} />
          <label className="block"><span className="label">Dollars per second of the card</span><input type="number" min={0} max={0.02} step={0.00001} className="field num" value={v.usdPerSecond} onChange={(e) => setV({ ...v, usdPerSecond: Number(e.target.value) })} /></label>
        </div>
        <label className="block"><span className="label">Workflow, exported for the API</span><input type="file" accept="application/json,.json" className="block w-full text-soft" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setV({ ...v, workflow: await f.text() }); }} /></label>
        <p className="text-[0.8125rem] text-mute">Put these words in the workflow where they belong: {"{{prompt}} {{seconds}} {{frames}} {{width}} {{height}} {{seed}} {{image1}} to {{image4}}"}. {v.workflow && "A workflow is loaded."}</p>
        <div className="flex items-center gap-3">
          <button className="btn btn-main" disabled={busy || !v.name || !v.endpoint || !v.workflow}>Save</button>
          {saved && <Sure disabled={busy} onSure={() => run(() => saveComfy(null))}>Remove</Sure>}
          <Note note={note} />
        </div>
      </form>
    </details>
  );
}
