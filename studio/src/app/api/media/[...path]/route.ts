import { signedIn } from "@/lib/auth";
import { linkFor, load, online, typeOf } from "@/lib/storage";

export async function GET(req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  if (!(await signedIn())) return new Response("Sign in", { status: 401 });
  const key = (await params).path.join("/");
  if (!/^[a-z]+\/[a-z0-9_-]+\.[a-z0-9]+$/i.test(key)) return new Response("Not found", { status: 404 });
  try {
    if (online) return new Response(null, { status: 302, headers: { location: await linkFor(key), "cache-control": "private, max-age=1800" } });
    const body = await load(key);
    const base = { "content-type": typeOf(key), "accept-ranges": "bytes", "cache-control": "private, max-age=86400" };
    const range = req.headers.get("range")?.match(/^bytes=(\d+)-(\d*)$/); // browsers ask for video in parts
    if (range) {
      const from = Number(range[1]);
      const to = Math.min(range[2] ? Number(range[2]) : body.length - 1, body.length - 1);
      if (from > to) return new Response(null, { status: 416, headers: { "content-range": `bytes */${body.length}` } });
      return new Response(new Uint8Array(body.subarray(from, to + 1)), { status: 206, headers: { ...base, "content-range": `bytes ${from}-${to}/${body.length}` } });
    }
    return new Response(new Uint8Array(body), { headers: base });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
