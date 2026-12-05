import { getDb, schema } from "@/lib/db";
import { getViewer } from "@/lib/session";
import { hit, clientIp, readJson } from "@/lib/rate-limit";

const ALLOWED = new Set([
  "$pageview",
  "episode_started",
  "episode_completed",
  "paywall_shown",
  "checkout_started",
  "share",
  "feed_swipe",
  "preview_played",
  "search",
]);

export async function POST(req: Request) {
  try {
    if (!(await hit(`events:${await clientIp()}`, 240, 60)).ok) return new Response(null, { status: 204 });
    const b = await readJson<{ name?: unknown; props?: unknown; path?: unknown; anonId?: unknown }>(req, 4_096);
    if (!b) return new Response(null, { status: 204 });
    const { name, props, path, anonId } = b;
    if (typeof name !== "string" || !ALLOWED.has(name)) return new Response(null, { status: 204 });
    const v = await getViewer();
    const db = await getDb();
    await db.insert(schema.event).values({
      name,
      props: typeof props === "object" && props && !Array.isArray(props) ? (props as Record<string, unknown>) : {},
      path: typeof path === "string" ? path.slice(0, 300) : null,
      anonId: typeof anonId === "string" ? anonId.slice(0, 64) : null,
      userId: v?.id ?? null,
    });
  } catch {}
  return new Response(null, { status: 204 });
}
