import { NextResponse } from "next/server";
import { getDb, schema as s } from "@/lib/db";
import { validUnsub } from "@/lib/campaign";
import { env } from "@/lib/env";
import { ownerAlert } from "@/lib/telegram";

const REASONS: Record<string, string> = { price: "Too expensive", content: "Not enough series I like", break: "Just taking a break", other: "Something else" };

/** One-click answer from the "Can I ask why?" email. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const u = q.get("u") ?? "";
  const r = q.get("r") ?? "";
  if (validUnsub(u, q.get("t") ?? "") && REASONS[r]) {
    const db = await getDb();
    await db.insert(s.event).values({ userId: u, name: "cancel_reason", props: { reason: r } });
    await ownerAlert("🗳 Why someone cancelled", [REASONS[r]]);
  }
  return NextResponse.redirect(`${env.appUrl}/?thanks=feedback`);
}
