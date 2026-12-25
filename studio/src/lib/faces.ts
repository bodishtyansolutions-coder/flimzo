import "server-only";
import path from "node:path";
import type { InferenceSession } from "onnxruntime-web";
import sharp from "sharp";

/**
 * Face check. YuNet finds the faces in a picture and SFace turns each one into 128 numbers;
 * the closer two sets of numbers, the more likely it is the same person. Runs on the studio's own server.
 */
const SIZE = 640;
const DIR = path.join(process.cwd(), "models");
/** OpenCV's published "same person" line for SFace. */
export const SAME_PERSON = 0.363;

type Point = [number, number];
export type Face = { score: number; box: { x: number; y: number; w: number; h: number }; marks: Point[]; vector: number[] };

let models: Promise<{ ort: typeof import("onnxruntime-web"); find: InferenceSession; compare: InferenceSession }> | undefined;
function load() {
  models ??= (async () => {
    const ort = await import("onnxruntime-web");
    ort.env.wasm.numThreads = 1;
    ort.env.logLevel = "error";
    const fs = await import("node:fs/promises");
    const open = async (f: string) => ort.InferenceSession.create(await fs.readFile(path.join(DIR, f)), { executionProviders: ["wasm"], logSeverityLevel: 3 });
    const [find, compare] = [await open("face_detection_yunet_2023mar.onnx"), await open("face_recognition_sface_2021dec.onnx")];
    return { ort, find, compare };
  })().catch((e) => {
    models = undefined;
    throw e;
  });
  return models;
}

type Raw = { data: Buffer; width: number; height: number };
const overlap = (a: Face["box"], b: Face["box"]) => {
  const w = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
  const h = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  return (w * h) / (a.w * a.h + b.w * b.h - w * h);
};

// where the eyes, nose and mouth corners sit in the 112x112 picture SFace was trained on
const TARGET: Point[] = [[38.2946, 51.6963], [73.5318, 51.5014], [56.0252, 71.7366], [41.5493, 92.3655], [70.7299, 92.2041]];

/** Turns, scales and moves the face so its marks land on TARGET (least squares), then reads the pixels. */
function align(img: Raw, marks: Point[]) {
  const mean = (p: Point[]) => p.reduce<Point>((s, [x, y]) => [s[0] + x / p.length, s[1] + y / p.length], [0, 0]);
  const [sx, sy] = mean(marks);
  const [tx, ty] = mean(TARGET);
  let a = 0, b = 0, n = 0;
  marks.forEach(([x, y], i) => {
    const dx = x - sx, dy = y - sy, ex = TARGET[i][0] - tx, ey = TARGET[i][1] - ty;
    a += dx * ex + dy * ey;
    b += dx * ey - dy * ex;
    n += dx * dx + dy * dy;
  });
  a /= n;
  b /= n;
  const det = a * a + b * b;
  const out = new Float32Array(3 * 112 * 112); // RGB planes
  const at = (x: number, y: number, c: number) => (x < 0 || y < 0 || x >= img.width || y >= img.height ? 0 : img.data[(y * img.width + x) * 3 + c]);
  for (let v = 0; v < 112; v++)
    for (let u = 0; u < 112; u++) {
      const ex = u - tx, ey = v - ty;
      const x = (a * ex + b * ey) / det + sx, y = (-b * ex + a * ey) / det + sy;
      const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
      for (let c = 0; c < 3; c++)
        out[c * 112 * 112 + v * 112 + u] =
          (at(x0, y0, c) * (1 - fx) + at(x0 + 1, y0, c) * fx) * (1 - fy) + (at(x0, y0 + 1, c) * (1 - fx) + at(x0 + 1, y0 + 1, c) * fx) * fy;
    }
  return out;
}

const unit = (v: number[]) => {
  const len = Math.hypot(...v) || 1;
  return v.map((x) => x / len);
};
export const similarity = (a: number[], b: number[]) => a.reduce((s, x, i) => s + x * b[i], 0);
export const average = (vectors: number[][]) => unit(vectors[0].map((_, i) => vectors.reduce((s, v) => s + v[i], 0)));

/** All faces in a picture, largest first. */
export async function findFaces(picture: Buffer): Promise<Face[]> {
  const { ort, find, compare } = await load();
  const { data, info } = await sharp(picture).rotate().removeAlpha().toColourspace("srgb").resize(1280, 1280, { fit: "inside", withoutEnlargement: true }).raw().toBuffer({ resolveWithObject: true });
  const img: Raw = { data, width: info.width, height: info.height };
  const scale = Math.min(SIZE / img.width, SIZE / img.height);
  const w = Math.round(img.width * scale), h = Math.round(img.height * scale);
  const small = await sharp(data, { raw: { width: img.width, height: img.height, channels: 3 } }).resize(w, h, { fit: "fill" }).raw().toBuffer();
  const input = new Float32Array(3 * SIZE * SIZE); // BGR planes, black padding
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) input[c * SIZE * SIZE + y * SIZE + x] = small[(y * w + x) * 3 + (2 - c)];
  const out = await find.run({ [find.inputNames[0]]: new ort.Tensor("float32", input, [1, 3, SIZE, SIZE]) });
  const read = (name: string) => out[name].data as Float32Array;

  const found: Omit<Face, "vector">[] = [];
  for (const s of [8, 16, 32]) {
    const cols = SIZE / s;
    const cls = read(`cls_${s}`), obj = read(`obj_${s}`), box = read(`bbox_${s}`), kps = read(`kps_${s}`);
    for (let i = 0; i < cols * cols; i++) {
      const score = Math.sqrt(Math.min(1, Math.max(0, cls[i])) * Math.min(1, Math.max(0, obj[i])));
      if (score < 0.7) continue;
      const c = i % cols, r = Math.floor(i / cols);
      const bw = Math.exp(box[i * 4 + 2]) * s, bh = Math.exp(box[i * 4 + 3]) * s;
      found.push({
        score,
        box: { x: ((c + box[i * 4]) * s - bw / 2) / scale, y: ((r + box[i * 4 + 1]) * s - bh / 2) / scale, w: bw / scale, h: bh / scale },
        marks: [0, 1, 2, 3, 4].map((k): Point => [((kps[i * 10 + k * 2] + c) * s) / scale, ((kps[i * 10 + k * 2 + 1] + r) * s) / scale]),
      });
    }
  }
  const keep: Omit<Face, "vector">[] = [];
  for (const f of found.sort((p, q) => q.score - p.score)) if (keep.every((k) => overlap(k.box, f.box) < 0.3)) keep.push(f);

  const faces: Face[] = [];
  // faces smaller than about 40 pixels carry too little detail to compare
  for (const f of keep.filter((k) => Math.min(k.box.w, k.box.h) >= 40).sort((p, q) => q.box.w * q.box.h - p.box.w * p.box.h).slice(0, 6)) {
    const r = await compare.run({ [compare.inputNames[0]]: new ort.Tensor("float32", align(img, f.marks), [1, 3, 112, 112]) });
    faces.push({ ...f, vector: unit(Array.from(r[compare.outputNames[0]].data as Float32Array)) });
  }
  return faces;
}

const middle = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor((v.length - 1) / 2)];

/**
 * Compares the faces seen in a clip with the people who should be in it.
 * In every frame each face goes to one person, closest pairs first, so someone who is off screen
 * while another person talks is not marked wrong. The score is the middle value over the frames.
 * null = that person's face was never visible (a shot from behind, for example).
 */
export function scorePeople(frames: Face[][], people: { assetId: string; name: string; face: number[] }[]) {
  const scores = people.map((): number[] => []);
  for (const faces of frames) {
    const pairs = people.flatMap((p, who) => faces.map((f) => ({ who, f, score: similarity(f.vector, p.face) }))).sort((a, b) => b.score - a.score);
    const taken = new Set<Face | number>();
    for (const { who, f, score } of pairs) {
      if (taken.has(who) || taken.has(f)) continue;
      taken.add(who).add(f);
      scores[who].push(score);
    }
  }
  return people.map((p, i) => ({ assetId: p.assetId, name: p.name, score: scores[i].length ? Math.round(middle(scores[i]) * 1000) / 1000 : null }));
}
