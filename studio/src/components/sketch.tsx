"use client";
import clsx from "clsx";
import { useMemo, useSyncExternalStore, type CSSProperties } from "react";
import { MOVES, rgb, type Direction, type Light, type Palette } from "@/lib/direction";

/**
 * A rough drawing of the chosen look: a figure lit by the chosen lights, in front of a place in the chosen colours.
 * It is worked out here in the browser, so it is free and instant.
 */
type Ball = [x: number, y: number, rx: number, ry: number, rz: number];
const BODY: Ball[] = [[0, 0.3, 0.15, 0.2, 0.17], [0, 0.53, 0.075, 0.13, 0.08], [0, 0.72, 0.34, 0.13, 0.15], [0, 0.92, 0.25, 0.32, 0.17], [0, 1.24, 0.22, 0.2, 0.16], [-0.34, 1, 0.07, 0.36, 0.08], [0.34, 1, 0.07, 0.36, 0.08], [-0.12, 1.75, 0.1, 0.55, 0.11], [0.12, 1.75, 0.1, 0.55, 0.11]];
const TALL = 2.35;
const HEIGHTS = { low: -40, eye: 5, high: 42, top: 82 };
const NEUTRAL: Light[] = [{ angle: -35, height: "high", color: "#fff6ea", power: 46, soft: 55 }, { angle: 60, height: "eye", color: "#9fb4d8", power: 14, soft: 80 }];

const cache = new Map<string, string>();
/** Draws the figure once per light setup. `part` 1 is the whole body, less keeps only the top. */
function figure(lights: Light[], tint: string, part = 1): string {
  const key = JSON.stringify([lights, tint, part]);
  const known = cache.get(key);
  if (known) return known;
  const w = 180;
  const h = Math.round(w * TALL * part);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  const img = ctx.createImageData(w, h);
  const skin = rgb(tint).map((v) => 0.55 + (v / 255) * 0.45);
  const lit = lights.map((l) => {
    const a = (l.angle * Math.PI) / 180;
    const e = (HEIGHTS[l.height] * Math.PI) / 180;
    return { d: [Math.sin(a) * Math.cos(e), -Math.sin(e), Math.cos(a) * Math.cos(e)], c: rgb(l.color).map((v) => ((v / 255) ** 2 * l.power) / 70), wrap: (l.soft / 100) * 0.55 };
  });
  for (let py = 0; py < h; py++)
    for (let px = 0; px < w; px++) {
      const x = px / w - 0.5;
      const y = py / w;
      const n = [0, 0, 0];
      let edge = 0;
      for (const [cx, cy, rx, ry, rz] of BODY) {
        const u = (x - cx) / rx;
        const v = (y - cy) / ry;
        const left = 1 - u * u - v * v;
        if (left <= 0) continue;
        edge = Math.max(edge, left);
        // the nearest part counts most, and close ones blend, so joints look soft
        const near = Math.sqrt(left);
        const one = [u / rx, v / ry, near / rz];
        const weight = Math.exp(rz * near * 45) / Math.hypot(...one);
        for (let i = 0; i < 3; i++) n[i] += one[i] * weight;
      }
      if (!edge) continue;
      const len = Math.hypot(...n);
      const sum = [0.012, 0.013, 0.016];
      for (const l of lit) {
        const dot = (n[0] * l.d[0] + n[1] * l.d[1] + n[2] * l.d[2]) / len;
        // light from behind also catches the edges
        const edgeLight = Math.max(0, -l.d[2]) * (1 - n[2] / len) ** 2 * Math.max(0, (n[0] * l.d[0] + n[1] * l.d[1]) / len + 0.35) * 2.2;
        const f = Math.max(0, (dot + l.wrap) / (1 + l.wrap)) + edgeLight;
        for (let i = 0; i < 3; i++) sum[i] += l.c[i] * f;
      }
      const at = (py * w + px) * 4;
      for (let i = 0; i < 3; i++) img.data[at + i] = 255 * Math.sqrt(1 - Math.exp(-1.25 * sum[i] * skin[i]));
      img.data[at + 3] = Math.min(1, edge * 14) * 255;
    }
  ctx.putImageData(img, 0, 0);
  const url = canvas.toDataURL();
  if (cache.size > 150) cache.clear();
  cache.set(key, url);
  return url;
}

const NO_PALETTE = ["#0b0d12", "#1c2230", "#46505f", "#cfd3d8", "#7e93b8"];
const five = (c: string[]) => (c.length >= 5 ? c : Array.from({ length: 5 }, (_, i) => c[Math.round((i / 4) * (c.length - 1))]));

/** A small place painted only with the palette: sky, moon, hills, a house with lit windows. */
export function Place({ colors, className, glow }: { colors?: string[]; className?: string; glow?: string }) {
  const [a, b, c, d, e] = five(colors ?? NO_PALETTE);
  const id = `g${[a, b, c, d].join("").replaceAll("#", "")}`;
  return (
    <svg viewBox="0 0 160 160" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden>
      <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={b} /><stop offset="0.7" stopColor={c} /><stop offset="1" stopColor={d} /></linearGradient></defs>
      <rect width="160" height="160" fill={`url(#${id})`} />
      {glow && <circle cx="80" cy="70" r="62" fill={glow} opacity="0.85" />}
      <circle cx="122" cy="34" r="13" fill={d} />
      <path d="M0 104 34 78l22 16 34-30 30 28 40-20v88H0z" fill={c} opacity="0.75" />
      <path d="M0 118h22V84l12-12 12 12v34h60V96h8v-9h7v9h9v22h30v42H0z" fill={b} />
      <path d="M28 90h5v8h-5zm8 0h5v8h-5zm76 14h4v6h-4zm10 0h4v6h-4z" fill={e} />
      <path d="M0 132c40-8 110 6 160-4v32H0z" fill={a} />
    </svg>
  );
}

const nothing = () => () => {};
const useMounted = () => useSyncExternalStore(nothing, () => true, () => false);
const step = ([x, y, s, r]: readonly number[]) => `translate(${x}%, ${y}%) rotate(${r}deg) scale(${s})`;
const FRAMES: Record<string, [scale: number, top: number]> = { detail: [3.6, 4], close: [1.75, 5], medium: [1, 0], full: [0.53, -20], wide: [0.26, 12], shoulder: [1.2, 0], two: [0.85, 2] };
const BLUR: Record<string, number> = { "1.4": 7, "2.8": 4, "5.6": 1.2, "11": 0 };
const GRAIN: Record<string, number> = { film35: 0.16, film16: 0.34, film8: 0.5, tape: 0.4, security: 0.5 };

export function Sketch({ d, ratio = "9:16", play = true, className }: { d: Direction; ratio?: string; play?: boolean; className?: string }) {
  const ready = useMounted();
  const lights = d.lighting?.lights ?? NEUTRAL;
  const tint = d.palette ? five(d.palette.colors)[3] : "#f3e6da";
  const person = useMemo(() => (ready ? figure(lights, tint) : undefined), [ready, lights, tint]);
  const behind = lights.find((l) => Math.abs((((l.angle % 360) + 540) % 360) - 180) > 170 && l.power > 60);
  const move = MOVES.find((x) => x.id === d.move);
  const [scale, top] = FRAMES[d.frame ?? "medium"];
  const run = (i: 0 | 2): CSSProperties => (move ? { "--a": step(move.path[i]), "--b": step(move.path[i + 1]), transform: step(move.path[i + 1]) } as CSSProperties : {});
  const stage = clsx("absolute inset-0 [transform-origin:50%_36%]", move && play && "stage");
  const colourless = d.palette?.id === "mono" || d.camera === "security";
  const one = (x: number, more?: CSSProperties) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={person} alt="" className="absolute max-w-none" style={{ height: "188%", left: `${50 + x}%`, top: `${12 + top}%`, transform: `translateX(-50%) scale(${scale})`, transformOrigin: "50% 12.8%", ...more }} />
  );
  return (
    <div role="img" aria-label="Rough sketch of the look" className={clsx("relative isolate overflow-hidden bg-black", className)} style={{ aspectRatio: ratio.replace(":", " / "), filter: colourless ? "grayscale(1)" : undefined }}>
      <div className="absolute inset-0" style={{ transform: d.angle === "tilted" ? "rotate(-9deg) scale(1.25)" : d.angle === "low" ? "perspective(600px) rotateX(14deg) scale(1.12)" : d.angle === "high" ? "perspective(600px) rotateX(-16deg) scale(1.15)" : undefined }}>
        <div className={stage} style={run(0)}><Place colors={d.palette?.colors} glow={behind?.color} className="h-full w-full scale-110 brightness-[0.8]" /></div>
        <div className="absolute inset-0" style={{ backdropFilter: `blur(${BLUR[d.aperture ?? "2.8"]}px)` }} />
        {person && <div className={stage} style={run(2)}>{d.frame === "two" ? <>{one(-19)}{one(19, { transform: `translateX(-50%) scale(${-scale}, ${scale})` })}</> : one(0)}{d.frame === "shoulder" && one(-34, { transform: "translateX(-50%) scale(2.1)", filter: "brightness(0.12) blur(3px)" })}</div>}
      </div>
      {GRAIN[d.camera ?? ""] && <div className="grain absolute inset-0" style={{ opacity: GRAIN[d.camera ?? ""] }} />}
    </div>
  );
}

/** Head and shoulders only, for picking a light. */
export function LitHead({ lights, className }: { lights: Light[]; className?: string }) {
  const ready = useMounted();
  const src = useMemo(() => (ready ? figure(lights, "#f3e6da", 0.42) : undefined), [ready, lights]);
  const behind = lights.find((l) => Math.abs((((l.angle % 360) + 540) % 360) - 180) > 170);
  return (
    <span className={clsx("relative block overflow-hidden bg-[#08090c]", className)} style={behind ? { background: `radial-gradient(circle at 50% 45%, ${behind.color}, #0a0806 85%)` } : undefined}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src && <img src={src} alt="" className="absolute inset-x-0 bottom-0 mx-auto h-[94%] w-auto" />}
    </span>
  );
}

export function Swatches({ p, className }: { p: Palette; className?: string }) {
  return <span className={clsx("flex overflow-hidden", className)} aria-hidden>{p.colors.map((c, i) => <span key={i} className="flex-1" style={{ background: c }} />)}</span>;
}
