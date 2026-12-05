import { cookies, headers } from "next/headers";
import { limit, readJson, clientIp } from "@/lib/rate-limit";
import { AFF_COOKIE, getAffiliateByHandle, getAffiliateSettings, recordClick, visitorHash } from "@/lib/affiliate";

/** Called by a partner page (or any page opened with ?via=handle). Logs the visit and remembers the partner. */
export async function POST(req: Request) {
  const slow = await limit("visit", 60, 600);
  if (slow) return slow;
  const body = (await readJson<Record<string, unknown>>(req, 4_096)) ?? {};
  const handle = typeof body.handle === "string" ? body.handle : "";
  const a = handle ? await getAffiliateByHandle(handle) : null;
  if (!a || a.status !== "approved") return Response.json({ ok: false }, { status: 404 });
  const h = await headers();
  const ip = await clientIp();
  const visitor = await visitorHash(ip, h.get("user-agent") ?? "");
  const counted = await recordClick(a, String(body.path ?? "/").slice(0, 300), String(body.referrer ?? "").slice(0, 500), visitor);
  const settings = await getAffiliateSettings();
  // last partner wins, for the cookie window set in the Affiliate Suite
  (await cookies()).set(AFF_COOKIE, a.id, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: settings.cookieDays * 86400 });
  return Response.json({ ok: true, counted });
}
