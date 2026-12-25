import "server-only";
import * as blenderApp from "./blender";
import { needKey } from "./connections";
import { newId } from "./db";
import type { VideoModel } from "./models";
import type { Recipe } from "./recipe";
import { linkFor, load } from "./storage";
import { practiceClip } from "./video";

export type Job = { prompt: string; seconds: number; ratio: string; pictures: string[]; voices: string[]; silent?: boolean; recipe?: Recipe | null };
export type Progress =
  | { state: "running"; progress: number | null; note?: string }
  | { state: "done"; video: Buffer }
  | { state: "failed"; message: string; retry: boolean };

/** The service clearly said no before starting, so nothing was charged. */
export class Refused extends Error {
  constructor(message: string, readonly retry: boolean) {
    super(message);
  }
}

type Adapter = {
  start(m: VideoModel, job: Job): Promise<string>;
  check(m: VideoModel, jobId: string, job: Job): Promise<Progress>;
  /** After the clip is stored, or when nobody wants it any more. */
  release?(jobId: string): Promise<void>;
};

const get = (b: unknown, ...path: (string | number)[]) => path.reduce<unknown>((v, k) => (v as Record<string | number, unknown> | null | undefined)?.[k], b);
const str = (v: unknown) => (typeof v === "string" || typeof v === "number" ? String(v) : "");

/** Everything that happens before the request leaves. A problem here means nothing was sent or charged. */
async function ready<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (e) {
    if (e instanceof Refused) throw e;
    throw new Refused(e instanceof Error ? e.message : "The shot could not be prepared", false);
  }
}
const links = (keys: string[]) => Promise.all(keys.map(linkFor));

/** One JSON request. 4xx answers are clear refusals; anything else is left as an ordinary error. */
async function call(url: string, key: string, body?: unknown): Promise<unknown> {
  const r = await fetch(url, {
    method: body ? "POST" : "GET",
    headers: { authorization: `Bearer ${key}`, ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(60_000),
    cache: "no-store",
  });
  const data: unknown = await r.json().catch(() => null);
  if (r.ok) return data;
  const said = str(get(data, "error", "message")) || str(get(data, "message"));
  const plain = r.status === 401 || r.status === 403 ? "The key was not accepted" : r.status === 402 ? "The account has no credit left" : r.status === 429 ? "The service is busy" : said || `Error ${r.status}`;
  if (r.status < 500) throw new Refused(plain, r.status === 429);
  throw new Error(plain);
}

async function download(url: string, key?: string) {
  const r = await fetch(url, { headers: key ? { authorization: `Bearer ${key}` } : {}, signal: AbortSignal.timeout(120_000), cache: "no-store" });
  if (!r.ok) throw new Error(`Downloading the clip failed (${r.status})`);
  return Buffer.from(await r.arrayBuffer());
}

const META = "https://api.meta.ai/v1";
const meta: Adapter = {
  async start(m, job) {
    const { key, pictures, voices } = await ready(async () => ({ key: await needKey("meta"), pictures: await links(job.pictures), voices: await links(job.voices) }));
    const data = await call(`${META}/videos`, key, {
      model: m.apiModel,
      prompt: job.prompt,
      duration: job.seconds,
      ratio: job.ratio,
      resolution: m.resolution,
      ...(pictures.length ? { reference_images: pictures.map((image_url) => ({ image_url })) } : {}),
      ...(voices.length ? { reference_audios: voices.map((audio_url) => ({ audio_url })) } : {}),
    });
    const id = str(get(data, "id"));
    if (!id) throw new Error("The service did not return a job number");
    return id;
  },
  async check(_m, id) {
    const key = await needKey("meta");
    const data = await call(`${META}/videos/${encodeURIComponent(id)}`, key);
    const status = get(data, "status");
    if (status === "completed") return { state: "done", video: await download(`${META}/videos/${encodeURIComponent(id)}/content`, key) };
    if (status === "failed") {
      const blocked = get(data, "error", "code") === "content_policy_violation";
      return { state: "failed", message: blocked ? "Blocked by Meta's content rules" : str(get(data, "error", "message")) || "The service could not make this clip", retry: get(data, "error", "retryable") === true };
    }
    return { state: "running", progress: null }; // Meta reports 0 until the clip is finished
  },
};

const MINIMAX = "https://api.minimax.io/v2";
const minimax: Adapter = {
  async start(m, job) {
    const { key, pictures, voices } = await ready(async () => ({ key: await needKey("minimax"), pictures: await links(job.pictures), voices: await links(job.voices) }));
    const data = await call(`${MINIMAX}/video_generation`, key, {
      model: m.apiModel,
      resolution: m.resolution,
      duration: job.seconds,
      ratio: job.ratio,
      content: [
        { type: "text", text: job.prompt.slice(0, 7000) },
        ...pictures.map((url) => ({ type: "image_url", role: "reference_image", image_url: { url } })),
        // a voice needs at least one picture next to it
        ...(pictures.length ? voices : []).map((url) => ({ type: "audio_url", role: "reference_audio", audio_url: { url } })),
      ],
    });
    const id = str(get(data, "task_id"));
    if (!id) throw new Error("The service did not return a job number");
    return id;
  },
  async check(_m, id) {
    const task = get(await call(`${MINIMAX}/query/video_generation/${encodeURIComponent(id)}`, await needKey("minimax")), "task");
    const status = get(task, "status");
    if (status === "succeeded") {
      const url = str(get(task, "content", "url"));
      if (!url.startsWith("https://")) throw new Error("The finished clip has no download link");
      return { state: "done", video: await download(url) };
    }
    if (status === "failed" || status === "cancelled") {
      const code = str(get(task, "error", "code"));
      const blocked = code === "1026" || code === "1027";
      return { state: "failed", message: blocked ? "Blocked by MiniMax's content rules" : str(get(task, "error", "message")) || "The service could not make this clip", retry: !blocked };
    }
    return { state: "running", progress: null };
  },
};

const OPENROUTER = "https://openrouter.ai/api/v1";
/** One key for many companies' models. Most of them ignore voice samples here, so only pictures are sent. */
const openrouter: Adapter = {
  async start(m, job) {
    const { key, pictures } = await ready(async () => ({ key: await needKey("openrouter"), pictures: await links(job.pictures) }));
    const data = await call(`${OPENROUTER}/videos`, key, {
      model: m.apiModel,
      prompt: job.prompt,
      duration: job.seconds,
      resolution: m.resolution,
      aspect_ratio: job.ratio,
      generate_audio: !job.silent,
      ...(pictures.length ? { input_references: pictures.map((url) => ({ type: "image_url", image_url: { url } })) } : {}),
    });
    const id = str(get(data, "id"));
    if (!id) throw new Error("The service did not return a job number");
    return id;
  },
  async check(_m, id) {
    const key = await needKey("openrouter");
    const data = await call(`${OPENROUTER}/videos/${encodeURIComponent(id)}`, key);
    const status = str(get(data, "status"));
    if (status === "completed") {
      const url = str(get(data, "unsigned_urls", 0));
      // the key only ever goes to OpenRouter itself
      if (!url.startsWith("https://openrouter.ai/")) throw new Error("The finished clip has no download link");
      return { state: "done", video: await download(url, key) };
    }
    if (["failed", "cancelled", "expired"].includes(status)) {
      const said = str(get(data, "error")) || str(get(data, "error", "message"));
      const blocked = /policy|moderation|inappropriate|sensitive|inspection/i.test(said);
      return { state: "failed", message: blocked ? "Blocked by the model's content rules" : said || "The service could not make this clip", retry: !blocked };
    }
    return { state: "running", progress: null };
  },
};

/** Blender on this computer: free, one clip at a time. */
const blender: Adapter = {
  async start(_m, job) {
    return ready(async () => {
      if (!job.recipe) throw new Error("Blender has no place that fits this shot. Choose another model.");
      const id = newId("bl");
      await blenderApp.startRender(id, { recipe: job.recipe, seconds: job.seconds, ratio: job.ratio }).catch((e) => {
        if (e instanceof blenderApp.Busy) throw new Refused(e.message, true);
        throw e;
      });
      return id;
    });
  },
  async check(_m, id) {
    const now = await blenderApp.lookAt(id);
    if (now.state === "running") return now;
    if (now.state === "failed") return { ...now, retry: false };
    return { state: "done", video: await blenderApp.clipOf(id) };
  },
  release: (id) => blenderApp.stopRender(id),
};

/** Behaves like a real service, with visible progress, but costs nothing. */
const practice: Adapter = {
  async start() {
    return `practice-${Date.now()}`;
  },
  async check(_m, id, job) {
    const total = Number(process.env.PRACTICE_MS ?? 12_000);
    const passed = Date.now() - Number(id.split("-")[1]);
    if (passed < total) return { state: "running", progress: Math.min(99, Math.round((passed / total) * 100)) };
    return { state: "done", video: await practiceClip(job.pictures[0] ? await load(job.pictures[0]) : null, Math.min(job.seconds, 6), job.ratio === "16:9") };
  },
};

export function adapterFor(m: VideoModel): Adapter {
  if (m.provider === "meta") return meta;
  if (m.provider === "minimax") return minimax;
  if (m.provider === "openrouter") return openrouter;
  if (m.provider === "blender") return blender;
  if (m.provider === "practice") return practice;
  throw new Error("This model has no connection yet");
}

/** One picture from Muse Image 2. With references, it keeps the same person or place. */
export async function makePicture(prompt: string, references: string[], size: string): Promise<Buffer> {
  const { key, images } = await ready(async () => ({ key: await needKey("meta"), images: (await links(references.slice(0, 10))).map((image_url) => ({ image_url })) }));
  const data = await call(`${META}/images/${images.length ? "edits" : "generations"}`, key, { model: "muse-image-2.0", prompt, n: 1, size, ...(images.length ? { images } : {}) });
  const b64 = str(get(data, "data", 0, "b64_json"));
  if (!b64) throw new Error("The service did not return a picture");
  return Buffer.from(b64, "base64");
}
