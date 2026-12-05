import { NextResponse } from "next/server";
import { runCampaign } from "@/lib/campaign";
import { getViewer } from "@/lib/session";
import { ownerAlert } from "@/lib/telegram";

export const maxDuration = 300;

/** Daily run of the founder email series. Called by Vercel Cron (Bearer CRON_SECRET) or by an admin. ?dry=1 lists without sending. */
export async function GET(req: Request) {
  const auth = req.headers.get("authorization");
  const cron = !!process.env.CRON_SECRET && auth === `Bearer ${process.env.CRON_SECRET}`;
  const v = cron ? null : await getViewer();
  if (!cron && v?.role !== "admin") return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  const dry = new URL(req.url).searchParams.get("dry") === "1";
  const sent = await runCampaign({ dryRun: dry });
  const ok = sent.filter((x) => x.ok).length;
  if (!dry && sent.length) {
    const by = Object.entries(sent.filter((x) => x.ok).reduce<Record<string, number>>((m, x) => ({ ...m, [x.key]: (m[x.key] ?? 0) + 1 }), {}))
      .map(([k, n]) => `${k}: ${n}`)
      .join(", ");
    await ownerAlert("📬 Founder emails sent today", [`${ok} sent${sent.length - ok ? `, ${sent.length - ok} failed` : ""}`, by]);
  }
  return NextResponse.json({ dry, count: sent.length, sent: sent.map(({ key, ok, error }) => ({ key, ok, error })) });
}
