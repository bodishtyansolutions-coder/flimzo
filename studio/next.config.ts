import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // the studio is its own app inside the Flimza repository
  outputFileTracingRoot: path.join(__dirname),
  serverExternalPackages: ["@electric-sql/pglite", "onnxruntime-web", "ffmpeg-static", "sharp", "@huggingface/transformers", "onnxruntime-node"],
  outputFileTracingIncludes: {
    "/**": [
      "./drizzle/**",
      "./models/*.onnx",
      "./assets/*.ttf",
      "./node_modules/ffmpeg-static/ffmpeg",
      "./node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm",
      "./node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs",
    ],
  },
  // a whole season of scripts goes over in one piece
  experimental: { serverActions: { bodySizeLimit: "16mb" } },
  turbopack: {
    root: path.join(__dirname),
    rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } },
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
    ];
  },
};

export default nextConfig;
