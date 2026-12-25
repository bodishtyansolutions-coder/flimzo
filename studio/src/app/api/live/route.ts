import { after } from "next/server";
import { signedIn } from "@/lib/auth";
import { tick } from "@/lib/engine";
import { getLive, getShots } from "@/lib/live";

export const maxDuration = 300;

/** The dashboard asks every two seconds. Each question also moves production one step forward. */
export async function GET(req: Request) {
  if (!(await signedIn())) return Response.json({ error: "Sign in" }, { status: 401 });
  after(() => tick().catch((e) => console.error("tick", e)));
  const body = new URL(req.url).searchParams.get("only") === "test" ? { shots: await getShots({ kind: "test" }) } : await getLive();
  return Response.json(body, { headers: { "cache-control": "no-store" } });
}
