import "server-only";
import { execFile, spawn } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import type { Recipe } from "./recipe";
import { surfacesFor } from "./polyhaven";
import { ffmpeg } from "./video";

const run = promisify(execFile);
const ROOT = path.join(process.env.STUDIO_DATA_DIR ?? path.join(process.cwd(), ".data"), "blender-jobs");
const SCRIPT = path.join(process.cwd(), "blender", "studio.py");
const PLACES = ["/Applications/Blender.app/Contents/MacOS/Blender", "/usr/local/bin/blender", "/opt/homebrew/bin/blender", "/usr/bin/blender", "/snap/bin/blender"];

export type Found = { path: string; version: string };
let found: Promise<Found | null> | undefined;
/** The Blender on this computer, or null. Looked up once, again after "Look again". */
export function findBlender(again = false) {
  if (again) found = undefined;
  return (found ??= (async () => {
    for (const p of process.env.BLENDER_PATH ? [process.env.BLENDER_PATH] : PLACES) {
      const version = await run(p, ["--version"], { timeout: 30_000 }).then((r) => r.stdout.match(/Blender (\d+\.\d+\.\d+)/)?.[1], () => undefined);
      if (version) return { path: p, version };
    }
    return null;
  })());
}

type Progress = { at: number; pid: number; frames: number; stage: string; done: number; left?: number; finished?: boolean; error?: string };
type Meta = { seconds: number; launches: number };
const dirOf = (id: string) => {
  if (!/^[a-z0-9_-]+$/i.test(id)) throw new Error("Unknown job");
  return path.join(ROOT, id);
};
const read = async <T>(file: string) => JSON.parse(await fs.readFile(file, "utf8").catch(() => "null")) as T | null;
const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch { return false; } };

/** Starts Blender in the background. It keeps going when the studio restarts, and goes on where it stopped when it does not. */
async function launch(id: string) {
  const blender = await findBlender();
  if (!blender) throw new Error("Blender was not found on this computer");
  const dir = dirOf(id);
  const log = await fs.open(path.join(dir, "log.txt"), "a");
  // a low priority keeps the computer usable while it renders
  const args = ["--background", "--factory-startup", "--disable-autoexec", "--python-exit-code", "1", "--python", SCRIPT, "--", path.join(dir, "job.json")];
  const child = process.platform === "win32" ? spawn(blender.path, args, { detached: true, stdio: ["ignore", log.fd, log.fd] }) : spawn("nice", ["-n", "10", blender.path, ...args], { detached: true, stdio: ["ignore", log.fd, log.fd] });
  await new Promise<void>((ok, no) => { child.once("spawn", ok); child.once("error", no); });
  child.unref();
  await fs.writeFile(path.join(dir, "pid"), String(child.pid));
  await log.close();
}
const pidOf = async (id: string) => Number(await fs.readFile(path.join(dirOf(id), "pid"), "utf8").catch(() => 0));

/** Jobs Blender is working on right now. One at a time: a laptop has one graphics card. */
export async function working() {
  const ids = await fs.readdir(ROOT).catch(() => [] as string[]);
  const out: string[] = [];
  for (const id of ids.filter((x) => /^bl_/.test(x))) {
    const p = await read<Progress>(path.join(ROOT, id, "frames", "progress.json"));
    const pid = await pidOf(id);
    if (pid && !p?.finished && !p?.error && alive(pid)) out.push(id);
  }
  return out;
}

/** Blender has one graphics card to itself, so everybody else waits. */
export class Busy extends Error {
  constructor() {
    super("Blender is busy with another shot");
  }
}
let turn: Promise<unknown> = Promise.resolve();
/** Starts are taken one after another, so two shots can never both find Blender free. */
export function startRender(...args: Parameters<typeof begin>) {
  const mine = turn.then(() => begin(...args));
  turn = mine.catch(() => {});
  return mine;
}

async function begin(id: string, job: { recipe: Recipe; seconds: number; ratio: string; still?: boolean }) {
  if (!(await findBlender())) throw new Error("Blender was not found on this computer");
  if ((await working()).length) throw new Busy();
  const dir = dirOf(id);
  await fs.mkdir(dir, { recursive: true });
  const small = job.ratio === "1:1" ? [1080, 1080] : job.ratio === "16:9" ? [1280, 720] : [720, 1280];
  const textures = await surfacesFor(job.recipe.set).catch(() => ({})); // free scans are a bonus, never a reason to fail
  await fs.writeFile(path.join(dir, "job.json"), JSON.stringify({ recipe: job.recipe, seconds: job.seconds, fps: 24, width: small[0], height: small[1], out: path.join(dir, "frames"), engine: process.env.BLENDER_ENGINE ?? "eevee", samples: Number(process.env.BLENDER_SAMPLES) || undefined, textures, ...(job.still ? { stills: "middle" } : {}) }));
  await fs.mkdir(path.join(dir, "frames"), { recursive: true });
  await fs.writeFile(path.join(dir, "meta.json"), JSON.stringify({ seconds: job.seconds, launches: 1 } satisfies Meta));
  await launch(id);
}

export type RenderState = { state: "running"; progress: number | null; note: string } | { state: "done"; frames: string[] } | { state: "failed"; message: string };
export async function lookAt(id: string): Promise<RenderState> {
  const dir = dirOf(id);
  const p = await read<Progress>(path.join(dir, "frames", "progress.json"));
  if (p?.finished) return { state: "done", frames: (await fs.readdir(path.join(dir, "frames"))).filter((f) => /^\d{4}\.png$/.test(f)).sort().map((f) => path.join(dir, "frames", f)) };
  if (p?.error) return { state: "failed", message: `Blender: ${p.error}` };
  if (!alive(await pidOf(id))) {
    const meta = await read<Meta>(path.join(dir, "meta.json"));
    if (!meta || meta.launches >= 3) return { state: "failed", message: "Blender stopped three times. The computer may be short of memory: close other programs and try again." };
    await fs.writeFile(path.join(dir, "meta.json"), JSON.stringify({ ...meta, launches: meta.launches + 1 }));
    await launch(id);
    return { state: "running", progress: null, note: "Blender stopped and was started again" };
  }
  if (!p) return { state: "running", progress: null, note: "Blender is starting" };
  const left = p.left === undefined ? "" : p.left > 90 ? `, about ${Math.round(p.left / 60)} min left` : `, about ${p.left} s left`;
  return { state: "running", progress: Math.round((p.done / p.frames) * 100), note: p.stage === "Rendering" ? `Picture ${p.done} of ${p.frames}${left}` : p.stage };
}

/** The finished pictures as one clip, with a silent sound track so it joins with the others. */
export async function clipOf(id: string): Promise<Buffer> {
  const dir = dirOf(id);
  const out = path.join(dir, "clip.mp4");
  const { seconds } = (await read<Meta>(path.join(dir, "meta.json")))!;
  await ffmpeg(["-framerate", "24", "-i", path.join(dir, "frames", "%04d.png"), "-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo", "-t", String(seconds), "-c:v", "libx264", "-preset", "slow", "-crf", "16", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", out], 10);
  return fs.readFile(out);
}

export async function clear(id: string) {
  await fs.rm(dirOf(id), { recursive: true, force: true });
}

/** Ends a render nobody wants any more. Only a process this studio started for this job. */
export async function stopRender(id: string) {
  const pid = await pidOf(id);
  if (pid && alive(pid)) try { process.kill(-pid, "SIGTERM"); } catch { /* it ended by itself */ }
  await clear(id);
}
