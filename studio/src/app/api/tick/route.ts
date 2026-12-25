import { tick } from "@/lib/engine";
import { tickPilot } from "@/lib/pilot";
import { tickRoom } from "@/lib/room";
import { tickWork } from "@/lib/work";
import { sameText } from "@/lib/secret";

export const maxDuration = 300;

/** Called by the worker or a scheduler, so production goes on with every window closed. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !sameText(req.headers.get("authorization") ?? "", `Bearer ${secret}`)) return new Response("Not allowed", { status: 401 });
  const until = Date.now() + 50_000;
  let steps = 0;
  const writing = tickRoom().catch((e) => { console.error("writing team", e); return 0; }); // can take minutes, so it runs beside production
  let pilot: Promise<unknown> | null = null; // making an episode takes minutes, and the shots go on meanwhile
  // one call a minute is enough: keep going for most of that minute
  while (Date.now() < until) {
    pilot ??= tickPilot().catch((e) => console.error("autopilot", e)).finally(() => { pilot = null; });
    steps += (await tick()) + (await tickWork().catch((e) => { console.error("work", e); return 0; }));
    await new Promise((r) => setTimeout(r, 3000));
  }
  await pilot;
  return Response.json({ steps: steps + (await writing) });
}
