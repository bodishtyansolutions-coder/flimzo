import type { Metadata } from "next";
import { desc } from "drizzle-orm";
import { CostLimits } from "@/components/costs";
import { Days } from "@/components/live";
import { usd } from "@/lib/format";
import { getDb, schema } from "@/lib/db";
import { getLive } from "@/lib/live";
import { MODELS, PICTURE_USD, PROVIDERS } from "@/lib/models";

export const metadata: Metadata = { title: "Costs" };
const WHAT: Record<string, string> = { video: "Video", picture: "Picture", writing: "Writing" };

export default async function Costs() {
  const live = await getLive();
  const last = (await (await getDb()).select().from(schema.spend).orderBy(desc(schema.spend.at)).limit(60)).filter((s) => s.usd > 0);
  return (
    <div className="max-w-5xl">
      <h1 className="text-xl font-semibold">Costs</h1>
      <p className="mt-1 max-w-prose text-soft">Money is counted before a job is sent, at list price. When the limit is reached, shots wait until the next day (midnight UTC).</p>
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <CostLimits limits={live.limits} />
        <div className="space-y-4">
          <Days days={live.days} />
          <section className="panel p-4">
            <h2 className="font-semibold">Prices</h2>
            <table className="num mt-2 w-full text-left text-[0.8125rem]"><tbody>
              {MODELS.filter((m) => m.usdPerSecond > 0).map((m) => <tr key={m.id} className="border-t border-line"><td className="py-1.5">{m.name}</td><td className="text-right text-soft">{usd(m.usdPerSecond)} a second{m.usdPerPicture > 0 && `, ${usd(m.usdPerPicture)} per picture`}</td></tr>)}
              <tr className="border-t border-line"><td className="py-1.5">Picture of a character or location</td><td className="text-right text-soft">{usd(PICTURE_USD)}</td></tr>
            </tbody></table>
            <p className="mt-2 text-xs text-mute">Checked on Dec 25, 2026. The services can change them.</p>
          </section>
        </div>
      </div>
      <h2 className="mt-8 font-semibold">Latest spending</h2>
      {!last.length ? <p className="mt-1 text-mute">Nothing spent yet.</p> : (
        <table className="num panel mt-3 w-full overflow-hidden text-left text-[0.8125rem]"><tbody>
          {last.map((s) => <tr key={s.id} className="border-t border-line first:border-0"><td className="px-4 py-2 text-soft">{s.at.toISOString().slice(0, 16).replace("T", " ")} UTC</td><td>{WHAT[s.kind] ?? s.kind}</td><td>{PROVIDERS.find((p) => p.id === s.provider)?.name ?? s.provider}</td><td className="px-4 text-right">{usd(s.usd)}</td></tr>)}
        </tbody></table>
      )}
    </div>
  );
}
