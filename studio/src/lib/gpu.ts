import "server-only";
import { asc, gte, lt } from "drizzle-orm";
import { getDb, newId, schema } from "./db";
import { getKey } from "./connections";

export type Server = {
  id: string;
  name: string;
  status: string;
  usdPerHour: number;
  minutes: number;
  gpus: { id: string; name: string; util: number; memory: number; history: number[] }[];
};
export type Gpus = { connected: boolean; balance: number | null; servers: Server[]; error: string };

type Pod = {
  id: string;
  name?: string;
  desiredStatus?: string;
  costPerHr?: number;
  machine?: { gpuDisplayName?: string } | null;
  runtime?: { uptimeInSeconds?: number; gpus?: { id: string; gpuUtilPercent?: number; memoryUtilPercent?: number }[] | null } | null;
};

const QUERY = `query { myself { clientBalance pods { id name desiredStatus costPerHr machine { gpuDisplayName } runtime { uptimeInSeconds gpus { id gpuUtilPercent memoryUtilPercent } } } } }`;
const state = ((globalThis as unknown as { __gpus?: { at: number; value?: Promise<Gpus> } }).__gpus ??= { at: 0 });

/** Rented servers right now. Asks RunPod at most every 5 seconds, however many windows are open. */
export function getGpus(): Promise<Gpus> {
  if (!state.value || Date.now() - state.at > 5000) {
    state.at = Date.now();
    state.value = read().catch((e) => ({ connected: true, balance: null, servers: [], error: e instanceof Error ? e.message : "RunPod did not answer" }));
  }
  return state.value;
}

async function read(): Promise<Gpus> {
  const key = await getKey("runpod");
  if (!key) return { connected: false, balance: null, servers: [], error: "" };
  const r = await fetch("https://api.runpod.io/graphql", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
    body: JSON.stringify({ query: QUERY }),
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
  });
  const body = (await r.json().catch(() => null)) as { data?: { myself?: { clientBalance?: number; pods?: Pod[] } } } | null;
  const me = body?.data?.myself;
  if (!r.ok || !me) throw new Error("RunPod did not answer");
  const db = await getDb();
  const pods = me.pods ?? [];
  const rows = pods.flatMap((p) => (p.runtime?.gpus ?? []).map((g) => ({ id: newId("gpu"), server: p.id, gpu: g.id, util: g.gpuUtilPercent ?? 0, memory: g.memoryUtilPercent ?? 0 })));
  if (rows.length) await db.insert(schema.gpuSample).values(rows);
  await db.delete(schema.gpuSample).where(lt(schema.gpuSample.at, new Date(Date.now() - 24 * 3600e3)));
  const past = rows.length ? await db.select().from(schema.gpuSample).where(gte(schema.gpuSample.at, new Date(Date.now() - 10 * 60e3))).orderBy(asc(schema.gpuSample.at)) : [];
  return {
    connected: true,
    balance: me.clientBalance ?? null,
    error: "",
    servers: pods.map((p) => ({
      id: p.id,
      name: p.name ?? p.id,
      status: p.desiredStatus ?? "",
      usdPerHour: p.costPerHr ?? 0,
      minutes: Math.round((p.runtime?.uptimeInSeconds ?? 0) / 60),
      gpus: (p.runtime?.gpus ?? []).map((g) => ({ id: g.id, name: p.machine?.gpuDisplayName ?? "Graphics card", util: g.gpuUtilPercent ?? 0, memory: g.memoryUtilPercent ?? 0, history: past.filter((s) => s.gpu === g.id).map((s) => s.util) })),
    })),
  };
}
