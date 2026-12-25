export type Cue = { from: number; to: number; text: string };

const TIME = /(?:(\d+):)?(\d{2}):(\d{2})[.,](\d{3})/;
const seconds = (m: RegExpExecArray) => Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4]) / 1000;
const ENTITIES: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&nbsp;": "\u00a0", "&lrm;": "\u200e", "&rlm;": "\u200f" };

/** Reads a WebVTT file (SRT works too) into plain-text lines with their times. Styling and positions are dropped. */
export function parseVtt(file: string): Cue[] {
  const cues: Cue[] = [];
  for (const block of file.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").split(/\n{2,}/)) {
    const lines = block.split("\n");
    const i = lines.findIndex((l) => l.includes("-->"));
    if (i < 0) continue;
    const [a, b] = lines[i].split("-->").map((x) => TIME.exec(x));
    if (!a || !b) continue;
    const text = lines
      .slice(i + 1)
      .join("\n")
      .replace(/<[^>]*>/g, "")
      .replace(/&(?:amp|lt|gt|nbsp|lrm|rlm);/g, (e) => ENTITIES[e])
      .trim();
    if (text && seconds(b) > seconds(a)) cues.push({ from: seconds(a), to: seconds(b), text });
  }
  return cues.sort((x, y) => x.from - y.from);
}

/** What to show at a moment; lines that overlap are stacked. */
export function textAt(cues: Cue[], time: number): string {
  return cues.filter((c) => time >= c.from && time < c.to).map((c) => c.text).join("\n");
}
