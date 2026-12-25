import "server-only";
import { eq } from "drizzle-orm";
import { findBlender } from "./blender";
import { getComfy } from "./comfy";
import { getDb, schema } from "./db";
import { PROVIDERS, type ProviderId } from "./models";
import { seal, unseal } from "./secret";

export async function getKey(provider: ProviderId): Promise<string | null> {
  const db = await getDb();
  const [r] = await db.select().from(schema.connection).where(eq(schema.connection.provider, provider));
  if (!r) return null;
  try {
    return unseal(r.cipher, provider);
  } catch {
    throw new Error("The saved key can't be opened. Paste it again in Connections.");
  }
}

export async function needKey(provider: ProviderId) {
  const key = await getKey(provider);
  if (!key) throw new Error(`Add the ${PROVIDERS.find((p) => p.id === provider)?.name ?? provider} key in Connections first`);
  return key;
}

export async function saveKey(provider: ProviderId, key: string) {
  const db = await getDb();
  const value = { cipher: seal(key, provider), hint: key.slice(-4), status: "untested", message: "", checkedAt: null };
  await db.insert(schema.connection).values({ provider, ...value }).onConflictDoUpdate({ target: schema.connection.provider, set: value });
}

/** Everything that can make clips right now: services with a working key, and Blender when it is installed. */
export async function connected(): Promise<string[]> {
  const rows = (await (await getDb()).select().from(schema.connection)).filter((c) => c.status === "ok").map((c) => c.provider);
  return [...rows, ...((await findBlender()) ? ["blender"] : []), ...(rows.includes("runpod") && (await getComfy()) ? ["comfy"] : [])];
}

/** The public site that finished episodes go to. */
export const SITE = (process.env.FLIMZA_URL ?? "https://www.flimza.com").replace(/\/$/, "");

type Probe = { url: string; init?: RequestInit; read?: (body: unknown) => string };
const bearer = (key: string) => ({ headers: { authorization: `Bearer ${key}` } });
const pick = (b: unknown, ...path: (string | number)[]) => path.reduce<unknown>((v, k) => (v as Record<string | number, unknown> | null | undefined)?.[k], b);

/** One free request per service that only works with a valid key. */
function probe(provider: ProviderId, key: string): Probe {
  switch (provider) {
    case "meta":
      return { url: "https://api.meta.ai/v1/videos?limit=1", init: bearer(key) };
    case "minimax":
      // an unknown task: a valid key gets "invalid task", a wrong one gets 401
      return { url: "https://api.minimax.io/v2/query/video_generation/0", init: bearer(key) };
    case "openrouter":
      return {
        url: "https://openrouter.ai/api/v1/key",
        init: bearer(key),
        read: (b) => (typeof pick(b, "data", "limit_remaining") === "number" ? `Left on this key: $${(pick(b, "data", "limit_remaining") as number).toFixed(2)}` : ""),
      };
    case "deepseek":
      return {
        url: "https://api.deepseek.com/user/balance",
        init: bearer(key),
        read: (b) => {
          const total = pick(b, "balance_infos", 0, "total_balance");
          return total === undefined ? "" : `Credit left: ${total} ${pick(b, "balance_infos", 0, "currency") ?? ""}`.trim();
        },
      };
    case "wavespeed":
      return { url: "https://api.wavespeed.ai/api/v3/balance", init: bearer(key), read: (b) => (typeof pick(b, "data", "balance") === "number" ? `Credit left: $${(pick(b, "data", "balance") as number).toFixed(2)}` : "") };
    case "google":
      return { url: "https://generativelanguage.googleapis.com/v1beta/models?pageSize=1", init: { headers: { "x-goog-api-key": key } } };
    case "fish":
      return { url: "https://api.fish.audio/wallet/self/api-credit", init: bearer(key), read: (b) => (pick(b, "credit") === undefined ? "" : `Credit left: $${Number(pick(b, "credit")).toFixed(2)}`) };
    case "flimza":
      // an empty list: a good key gets "nothing to upload", a wrong one gets 401
      return { url: `${SITE}/api/studio/uploads`, init: { method: "POST", headers: { ...bearer(key).headers, "content-type": "application/json" }, body: JSON.stringify({ files: [] }) } };
    case "runpod":
      return {
        url: "https://api.runpod.io/graphql",
        init: { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${key}` }, body: JSON.stringify({ query: "query { myself { clientBalance } }" }) },
        read: (b) => {
          const balance = pick(b, "data", "myself", "clientBalance");
          if (balance === undefined) throw new Error("RunPod did not accept this key");
          return `Credit left: $${Number(balance).toFixed(2)}`;
        },
      };
    default:
      throw new Error("Unknown service");
  }
}

export async function testKey(provider: ProviderId) {
  const key = await needKey(provider);
  let status = "failed";
  let message = "";
  try {
    const p = probe(provider, key);
    const r = await fetch(p.url, { ...p.init, signal: AbortSignal.timeout(15000), cache: "no-store" });
    const badKey = r.status === 401 || r.status === 403 || (provider === "google" && r.status === 400);
    if (badKey) message = "The service did not accept this key";
    else if (provider === "flimza" && r.status === 404) message = "The site does not have this door yet. It opens when the Theater Suite update is live.";
    else if (r.status === 402) message = "The key works, but the account has no credit";
    else if (r.ok || (provider === "minimax" && (r.status === 400 || r.status === 404)) || (provider === "flimza" && r.status === 400)) {
      message = p.read && r.ok ? p.read(await r.json().catch(() => null)) : "";
      status = "ok";
    } else message = `The service answered with error ${r.status}. Try again later.`;
  } catch (e) {
    message = e instanceof Error && e.name !== "TimeoutError" && !(e instanceof TypeError) ? e.message : "The service could not be reached";
  }
  await (await getDb()).update(schema.connection).set({ status, message, checkedAt: new Date() }).where(eq(schema.connection.provider, provider));
  return { status, message };
}
