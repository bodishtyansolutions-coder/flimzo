import { and, eq, isNull } from "drizzle-orm";
import { getDb, schema as s } from "@/lib/db";
import { getViewer } from "@/lib/session";
import { credit } from "@/lib/wallet";
import { REFERRAL_BONUS } from "@/lib/products";
import { limit } from "@/lib/rate-limit";

export async function POST(req: Request) {
  const v = await getViewer();
  if (!v) return Response.json({ ok: false }, { status: 401 });
  const slow = await limit("referral", 10, 3600, v.id);
  if (slow) return slow;
  const { code } = await req.json().catch(() => ({}));
  if (typeof code !== "string" || code.length > 20) return Response.json({ ok: false }, { status: 400 });
  const db = await getDb();
  const [ref] = await db.select().from(s.user).where(eq(s.user.referralCode, code.trim().toUpperCase()));
  if (!ref || ref.id === v.id) return Response.json({ ok: false, error: "Invalid code" }, { status: 400 });
  const updated = await db
    .update(s.user)
    .set({ referredBy: ref.id })
    .where(and(eq(s.user.id, v.id), isNull(s.user.referredBy)))
    .returning({ id: s.user.id });
  if (!updated.length) return Response.json({ ok: false, error: "Already used" }, { status: 400 });
  await credit(v.id, REFERRAL_BONUS, "bonus", "referral", "Invite code bonus");
  await credit(ref.id, REFERRAL_BONUS, "bonus", "referral", `${v.name} joined with your invite`);
  return Response.json({ ok: true });
}
