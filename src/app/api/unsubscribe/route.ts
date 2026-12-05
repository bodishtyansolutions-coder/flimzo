import { getDb, schema as s } from "@/lib/db";
import { validUnsub } from "@/lib/campaign";
import { env } from "@/lib/env";

async function off(u: string) {
  const db = await getDb();
  await db.insert(s.prefs).values({ userId: u, emailFounder: false }).onConflictDoUpdate({ target: s.prefs.userId, set: { emailFounder: false } });
}

const page = (title: string, body: string) =>
  new Response(
    `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title></head><body style="margin:0;background:#000;color:#e9e9ee;font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;display:grid;place-items:center;min-height:100vh;"><div style="max-width:420px;padding:32px;text-align:center;"><p style="font-size:26px;font-weight:700;letter-spacing:-0.04em;color:#fff;margin:0 0 24px;">flimza</p><h1 style="font-size:22px;margin:0 0 12px;">${title}</h1><p style="color:#a9a9b2;line-height:1.6;">${body}</p><p style="margin-top:28px;"><a href="${env.appUrl}/account/settings" style="color:#8db2ff;">Email settings</a> · <a href="${env.appUrl}/" style="color:#8db2ff;">Back to Flimza</a></p></div></body></html>`,
    { headers: { "content-type": "text/html; charset=utf-8" } },
  );

/** Link in the email body: unsubscribes straight away and confirms. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const u = q.get("u") ?? "";
  if (!validUnsub(u, q.get("t") ?? "")) return page("This link isn't valid", "You can turn these emails off any time in your email settings.");
  await off(u);
  return page("You're unsubscribed", "You won't get any more emails from George. Account emails like password resets still arrive. Changed your mind? Switch them back on in your email settings.");
}

/** One-click unsubscribe from the mail app (RFC 8058). */
export async function POST(req: Request) {
  const q = new URL(req.url).searchParams;
  const u = q.get("u") ?? "";
  if (validUnsub(u, q.get("t") ?? "")) await off(u);
  return new Response(null, { status: 200 });
}
