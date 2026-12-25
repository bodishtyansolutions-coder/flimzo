import "server-only";
import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);

export async function ffmpeg(args: string[], minutes = 2) {
  const bin = process.env.FFMPEG_PATH ?? ((await import("ffmpeg-static")).default as unknown as string | null);
  if (!bin) throw new Error("The video tool is missing on this server");
  // no job may fill the disk or outlive its time, whatever goes wrong
  return run(bin, ["-hide_banner", "-nostdin", "-y", ...args.slice(0, -1), "-fs", "12G", args.at(-1)!], { maxBuffer: 8 << 20, timeout: minutes * 60_000, killSignal: "SIGKILL" });
}

export async function inTemp<T>(work: (dir: string) => Promise<T>) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "studio-"));
  try {
    return await work(dir);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

/** Length of the picture in seconds, and whether the file has sound. Every frame is read, because headers and copied packets can be a few frames off. */
export async function lengthOfFile(file: string) {
  // counts frames at 24 a second: the times ffmpeg prints mean different things in different versions
  const { stderr } = await ffmpeg(["-i", file, "-map", "0:v:0", "-vf", "fps=24", "-f", "null", "-"], 5);
  const frames = [...stderr.matchAll(/frame=\s*(\d+)/g)].pop();
  return { seconds: frames ? Number(frames[1]) / 24 : 0, sound: /Stream #0:\d+.*: Audio:/.test(stderr) };
}

/** Still pictures spread over the clip, for the face check and the thumbnail. */
export function framesOf(video: Buffer, count = 5): Promise<Buffer[]> {
  return inTemp(async (dir) => {
    const file = path.join(dir, "in.mp4");
    await fs.writeFile(file, video);
    const { seconds } = await lengthOfFile(file);
    if (!seconds) throw new Error("The clip could not be read");
    const frames: Buffer[] = [];
    for (let i = 0; i < count; i++) {
      const out = path.join(dir, `${i}.jpg`);
      await ffmpeg(["-ss", ((seconds * (i + 0.5)) / count).toFixed(2), "-i", file, "-frames:v", "1", "-q:v", "3", out]);
      const frame = await fs.readFile(out).catch(() => null);
      if (frame) frames.push(frame);
    }
    if (!frames.length) throw new Error("The clip has no pictures in it");
    return frames;
  });
}

/** The very last picture of a clip. */
export function lastFrameOf(video: Buffer): Promise<Buffer> {
  return inTemp(async (dir) => {
    const file = path.join(dir, "in.mp4");
    const out = path.join(dir, "last.jpg");
    await fs.writeFile(file, video);
    // every frame of the last second overwrites the one before, so the last one stays
    await ffmpeg(["-sseof", "-1", "-i", file, "-update", "1", "-q:v", "2", out]);
    return fs.readFile(out);
  });
}

/** The free practice clip: a slow zoom over one of the reference pictures. */
export function practiceClip(picture: Buffer | null, seconds: number, wide: boolean): Promise<Buffer> {
  const [w, h] = wide ? [854, 480] : [480, 854];
  return inTemp(async (dir) => {
    const out = path.join(dir, "out.mp4");
    const src = path.join(dir, "in.jpg");
    const { default: sharp } = await import("sharp");
    const still = picture
      ? sharp(picture).rotate().resize(w, h, { fit: "cover", position: "top" })
      : sharp({ create: { width: w, height: h, channels: 3, background: "#101a2c" } });
    await fs.writeFile(src, await still.jpeg({ quality: 90 }).toBuffer());
    await ffmpeg(["-loop", "1", "-framerate", "24", "-t", String(seconds), "-i", src, "-vf", `scale=${w * 2}:-2,zoompan=z='1+0.0006*on':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s=${w}x${h}:fps=24`, "-c:v", "libx264", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-movflags", "+faststart", out]);
    return fs.readFile(out);
  });
}
