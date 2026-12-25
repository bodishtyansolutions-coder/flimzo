import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { spokenIn, type CutClip } from "./cut";
import { inArray, eq } from "drizzle-orm";
import { getDb, schema } from "./db";
import { load } from "./storage";
import { ffmpeg, inTemp } from "./video";
import { exactSubs, type Heard } from "./words";

/** Whisper base (MIT), run on this computer. Downloaded once, about 80 MB. */
const MODEL = "onnx-community/whisper-base_timestamped";
type Listener = (audio: Float32Array, options: object) => Promise<{ chunks?: { text: string; timestamp: [number, number | null] }[] }>;
let listener: Promise<Listener> | undefined;
async function getListener() {
  listener ??= (async () => {
    const t = await import("@huggingface/transformers").catch(() => {
      throw new Error("The listening tool is not installed. Run npm install in the studio folder.");
    });
    t.env.cacheDir = path.join(process.env.STUDIO_DATA_DIR ?? path.join(process.cwd(), ".data"), "models");
    return (await t.pipeline("automatic-speech-recognition", MODEL, { dtype: "q8" })) as unknown as Listener;
  })().catch((e) => {
    listener = undefined;
    throw e instanceof TypeError ? new Error("The listening tool could not be downloaded. Check the connection.") : e;
  });
  return listener;
}

async function hear(videoKey: string): Promise<Heard[]> {
  const listen = await getListener();
  const audio = await inTemp(async (dir) => {
    await fs.writeFile(path.join(dir, "in.mp4"), await load(videoKey));
    const out = path.join(dir, "a.f32");
    await ffmpeg(["-i", path.join(dir, "in.mp4"), "-map", "0:a:0", "-ac", "1", "-ar", "16000", "-f", "f32le", out]);
    const b = await fs.readFile(out);
    return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + Math.floor(b.length / 4) * 4));
  });
  const { chunks = [] } = await listen(audio, { return_timestamps: "word", chunk_length_s: 30, language: "en" });
  return chunks.map((c) => ({ text: c.text, from: c.timestamp[0], to: c.timestamp[1] ?? c.timestamp[0] + 0.3 }));
}

/** Moves the subtitles of every clip to the moment each word is spoken. Lines you changed by hand keep your words. */
export async function timeWords(clips: CutClip[]): Promise<{ clips: CutClip[]; exact: number }> {
  const takes = await (await getDb()).select({ id: schema.take.id, prompt: schema.shot.prompt }).from(schema.take).innerJoin(schema.shot, eq(schema.shot.id, schema.take.shotId)).where(inArray(schema.take.id, clips.map((c) => c.takeId)));
  const known = new Map<string, Heard[]>();
  const out: CutClip[] = [];
  let exact = 0;
  for (const c of clips) {
    const mine = c.subs.map((s) => s.text).join(" ");
    const lines = spokenIn(takes.find((t) => t.id === c.takeId)?.prompt ?? "");
    const script = lines.join(" ");
    const words = script.replace(/\s+/g, " ") === mine.replace(/\s+/g, " ") ? lines : c.subs.map((s) => s.text);
    if (!mine || !c.speech.length) {
      out.push(c);
      continue;
    }
    if (!known.has(c.videoKey)) known.set(c.videoKey, await hear(c.videoKey));
    const subs = exactSubs(words, known.get(c.videoKey)!, c.length, (i) => `${c.key}-${i}`);
    if (subs) exact++;
    out.push(subs ? { ...c, subs } : c);
  }
  return { clips: out, exact };
}
