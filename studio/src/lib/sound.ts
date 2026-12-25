/**
 * Listening to a sound: where someone talks, and where the beat falls. Input is mono audio at RATE.
 *
 * `beatsOf` follows analyze() in FableCut's beats.js. MIT License, Copyright (c) 2026 ronak-create.
 * The full notice is in THIRD_PARTY.md.
 */
export const RATE = 22050;

/** Parts where the sound rises clearly over the background of the clip. */
export function speechOf(x: Float32Array): [number, number][] {
  const hop = Math.round(RATE * 0.05);
  const n = Math.floor(x.length / hop);
  if (n < 4) return [];
  const db = Array.from({ length: n }, (_, i) => {
    let s = 0;
    for (let j = i * hop; j < (i + 1) * hop; j++) s += x[j] * x[j];
    return 10 * Math.log10(s / hop + 1e-12);
  });
  const sorted = [...db].sort((a, b) => a - b);
  const quiet = sorted[Math.floor(n * 0.1)];
  const loud = sorted[Math.floor(n * 0.95)];
  if (loud < -50) return [];
  const limit = loud - quiet < 10 ? loud - 30 : Math.max(quiet + 8, loud - 25);
  const out: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    if (db[i] < limit) continue;
    const from = i * 0.05;
    const last = out.at(-1);
    if (last && from - last[1] < 0.35) last[1] = from + 0.05;
    else out.push([from, from + 0.05]);
  }
  return out.filter(([a, b]) => b - a >= 0.15).map(([a, b]) => [Math.round(a * 100) / 100, Math.round(b * 100) / 100]);
}

const HOP = 512;
const WIN = 1024;
/** Times of the beats: moments where the energy jumps, at least a quarter second apart. */
export function beatsOf(x: Float32Array): number[] {
  const n = Math.max(0, Math.floor((x.length - WIN) / HOP));
  if (n < 20) return [];
  const energy = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let j = 0; j < WIN; j++) s += x[i * HOP + j] ** 2;
    energy[i] = s / WIN;
  }
  // how much each moment rises over the ones just before it
  const rise = new Float64Array(n);
  let top = 0;
  for (let i = 1; i < n; i++) {
    let sum = 0;
    const from = Math.max(0, i - 8);
    for (let j = from; j < i; j++) sum += energy[j];
    rise[i] = Math.max(0, energy[i] - sum / (i - from));
    top = Math.max(top, rise[i]);
  }
  if (!top) return [];
  const gap = Math.round((0.25 * RATE) / HOP);
  const around = Math.round(RATE / HOP);
  const beats: number[] = [];
  let last = -gap;
  for (let i = 3; i < n - 3; i++) {
    const v = rise[i] / top;
    if (v < 0.05 || i - last < gap) continue;
    let peak = true;
    for (let j = i - 3; j <= i + 3; j++) if (rise[j] > rise[i]) peak = false;
    if (!peak) continue;
    let sum = 0;
    const a = Math.max(0, i - around);
    const b = Math.min(n, i + around);
    for (let j = a; j < b; j++) sum += rise[j];
    if (rise[i] < (sum / (b - a)) * 1.5) continue;
    // the rise shows up about half a window after the hit itself
    beats.push(Math.round(((i * HOP) / RATE + WIN / 2 / RATE) * 1000) / 1000);
    last = i;
  }
  return beats;
}
