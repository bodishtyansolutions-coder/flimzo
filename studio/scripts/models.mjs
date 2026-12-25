// Downloads the two small models used for the face check (once) and verifies them.
// YuNet finds faces (MIT licence), SFace compares them (Apache 2.0). Both come from OpenCV's model zoo.
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const BASE = "https://media.githubusercontent.com/media/opencv/opencv_zoo/main/models";
const FILES = [
  { name: "face_detection_yunet_2023mar.onnx", dir: "face_detection_yunet", sha: "8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4" },
  { name: "face_recognition_sface_2021dec.onnx", dir: "face_recognition_sface", sha: "0ba9fbfa01b5270c96627c4ef784da859931e02f04419c829e83484087c34e79" },
];
const out = path.join(process.cwd(), "models");
fs.mkdirSync(out, { recursive: true });
const sha = (b) => createHash("sha256").update(b).digest("hex");

for (const f of FILES) {
  const file = path.join(out, f.name);
  if (fs.existsSync(file) && sha(fs.readFileSync(file)) === f.sha) continue;
  const res = await fetch(`${BASE}/${f.dir}/${f.name}`);
  if (!res.ok) throw new Error(`[models] ${f.name}: download failed (${res.status})`);
  const body = Buffer.from(await res.arrayBuffer());
  if (sha(body) !== f.sha) throw new Error(`[models] ${f.name}: the file is not the expected one`);
  fs.writeFileSync(file, body);
  console.log(`[models] ${f.name} ready`);
}
