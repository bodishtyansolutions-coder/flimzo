import { timingSafeEqual } from "node:crypto";
import { fulfill, extendPass } from "@/lib/wallet";

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/**
 * RevenueCat webhook for the mobile app (later).
 * Configure in RevenueCat → Integrations → Webhooks, with the Authorization header = REVENUECAT_WEBHOOK_AUTH.
 * app_user_id must be the Flimzo user id. Product identifiers should match lib/products.ts ids.
 */
export async function POST(req: Request) {
  const auth = process.env.REVENUECAT_WEBHOOK_AUTH;
  if (!auth || !same(req.headers.get("authorization") ?? "", auth)) return new Response("Unauthorized", { status: 401 });
  const { event } = await req.json();
  const userId: string | undefined = event?.app_user_id;
  const productId: string | undefined = event?.product_id;
  if (!userId || !productId) return Response.json({ ok: true });
  if (event.type === "NON_RENEWING_PURCHASE" || event.type === "INITIAL_PURCHASE") {
    await fulfill(userId, productId, "revenuecat", event.transaction_id ?? event.id, Math.round((event.price ?? 0) * 100));
  } else if (event.type === "RENEWAL" && event.expiration_at_ms) {
    await extendPass(userId, productId, 0, new Date(event.expiration_at_ms));
  } else if (event.type === "EXPIRATION") {
    await extendPass(userId, productId, 0, new Date());
  }
  return Response.json({ ok: true });
}
