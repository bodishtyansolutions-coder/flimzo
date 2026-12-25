import { tick } from "@/lib/engine";
import { tickRoom } from "@/lib/room";
import { sameText } from "@/lib/secret";

export const maxDuration = 300;

/** Called by the worker or a scheduler, so production goes on with every window closed. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !sameText(req.headers.get("authorization") ?? "", `Bearer ${secret}`)) return new Response("Not allowed", { status: 401 });
  const until = Date.now() + 50_000;
  let steps = 0;
  const writing = tickRoom().catch((e) => { console.error("writing team", e); return 0; }); // can take minutes, so it runs beside production
  // one call a minute is enough: keep going for most of that minute
  while (Date.now() < until) {
    steps += await tick();
    await new Promise((r) => setTimeout(r, 3000));
  }
  return Response.json({ steps: steps + (await writing) });
}
