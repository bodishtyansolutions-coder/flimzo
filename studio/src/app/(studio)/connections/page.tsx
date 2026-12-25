import type { Metadata } from "next";
import { ConnectionRow } from "@/components/connections";
import { Comfy } from "@/components/comfy";
import { findBlender } from "@/lib/blender";
import { getComfy } from "@/lib/comfy";
import { getDb, schema } from "@/lib/db";
import { PROVIDERS } from "@/lib/models";

export const metadata: Metadata = { title: "Connections" };

export default async function Connections() {
  const rows = await (await getDb()).select().from(schema.connection);
  const list = PROVIDERS.map((p) => {
    const r = rows.find((x) => x.provider === p.id);
    return <ConnectionRow key={p.id} provider={p} saved={r ? { hint: r.hint, status: r.status, message: r.message } : null} />;
  });
  const blender = await findBlender();
  return (
    <div className="max-w-3xl">
      <h1 className="text-xl font-semibold">Connections</h1>
      <p className="mt-1 max-w-prose text-soft">Paste a key and it is tested right away. Keys are stored encrypted and never shown again.</p>
      <div className="panel mt-6 divide-y divide-line">{list}</div>
      <h2 className="mt-8 font-semibold">On this computer</h2>
      <div className="panel mt-3 flex items-center gap-4 p-4 sm:p-5">
        <div className="flex-1"><h3 className="font-semibold">Blender</h3><p className="text-[0.8125rem] text-mute">Free places, weather and effects. Surfaces by <a className="underline underline-offset-2" href="https://polyhaven.com" target="_blank" rel="noreferrer">Poly Haven</a>, free for everyone (CC0).</p></div>
        <p className="text-[0.8125rem]">{blender ? <span className="text-good">Connected, version {blender.version}</span> : <span className="text-warn">Not found</span>}</p>
      </div>
      <Comfy saved={await getComfy()} connected={rows.some((r) => r.provider === "runpod" && r.status === "ok")} />
    </div>
  );
}
