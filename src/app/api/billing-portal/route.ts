import { eq } from "drizzle-orm";
import { getViewer } from "@/lib/session";
import { stripe } from "@/lib/stripe";
import { env } from "@/lib/env";
import { getDb, schema as s } from "@/lib/db";

export async function POST() {
  const v = await getViewer();
  if (!v || !stripe) return Response.redirect(`${env.appUrl}/account`, 303);
  const db = await getDb();
  const [w] = await db.select().from(s.wallet).where(eq(s.wallet.userId, v.id));
  if (!w?.stripeCustomerId) return Response.redirect(`${env.appUrl}/account`, 303);
  const portal = await stripe.billingPortal.sessions.create({ customer: w.stripeCustomerId, return_url: `${env.appUrl}/account` });
  return Response.redirect(portal.url, 303);
}
