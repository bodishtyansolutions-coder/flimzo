import { after } from "next/server";
import { signedIn } from "@/lib/auth";
import { tick } from "@/lib/engine";
import { tickPilot } from "@/lib/pilot";
import { tickRoom } from "@/lib/room";
import { tickWork } from "@/lib/work";
import { getLive, getShots } from "@/lib/live";

export const maxDuration = 300;

/** The dashboard asks every two seconds, other screens every three. Each question also moves production one step forward. */
export async function GET(req: Request) {
  if (!(await signedIn())) return Response.json({ error: "Sign in" }, { status: 401 });
  after(() => tick().catch((e) => console.error("tick", e)));
  after(() => tickWork().catch((e) => console.error("work", e)));
  after(() => tickPilot().catch((e) => console.error("autopilot", e)));
  after(() => tickRoom().catch((e) => console.error("writing team", e)));
  const only = new URL(req.url).searchParams.get("only");
  if (only === "nothing") return Response.json({});
  const body = only === "test" || only === "free" ? { shots: await getShots({ kind: only }) } : await getLive();
  return Response.json(body, { headers: { "cache-control": "no-store" } });
}
