import type { Metadata } from "next";
import { ConnectionRow } from "@/components/connections";
import { getDb, schema } from "@/lib/db";
import { PROVIDERS } from "@/lib/models";

export const metadata: Metadata = { title: "Connections" };

export default async function Connections() {
  const rows = await (await getDb()).select().from(schema.connection);
  const group = (when: "now" | "later") => PROVIDERS.filter((p) => p.when === when).map((p) => {
    const r = rows.find((x) => x.provider === p.id);
    return <ConnectionRow key={p.id} provider={p} saved={r ? { hint: r.hint, status: r.status, message: r.message } : null} />;
  });
  return (
    <div className="max-w-3xl">
      <h1 className="text-xl font-semibold">Connections</h1>
      <p className="mt-1 max-w-prose text-soft">Paste a key and it is tested right away. Keys are stored encrypted and never shown again.</p>
      <div className="panel mt-6 divide-y divide-line">{group("now")}</div>
      <h2 className="mt-8 font-semibold">For later steps</h2>
      <p className="mt-1 text-soft">RunPod already shows your graphics cards on the Live page. The others are not used yet.</p>
      <div className="panel mt-3 divide-y divide-line">{group("later")}</div>
    </div>
  );
}
