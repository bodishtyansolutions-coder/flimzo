import { NextResponse } from "next/server";
import { getViewer } from "@/lib/session";
import { previewAll } from "@/lib/campaign";
import { layout } from "@/lib/email";
import { env } from "@/lib/env";

/** Admin only: every founder email rendered, one under another. */
export async function GET() {
  const v = await getViewer();
  if (!v) return NextResponse.redirect(new URL("/login?next=/api/admin/campaign-preview", env.appUrl));
  if (v.role !== "admin") return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  const parts = previewAll(v.name.split(/\s+/)[0] || "George").map(
    (m) => `<div style="background:#111;color:#ddd;font:13px -apple-system,Segoe UI,Arial;padding:14px 20px;border-top:3px solid #0057ff;"><b>${m.key}</b> · Subject: <b>${m.subject}</b> · Preview: ${m.preheader}</div>${layout(m.html, { preheader: m.preheader, unsubscribeUrl: "#" }).replace(/^<!doctype html>/i, "")}`,
  );
  return new Response(`<!doctype html><html><head><meta charset="utf-8"><title>Founder emails preview</title></head><body style="margin:0;background:#000">${parts.join("")}</body></html>`, { headers: { "content-type": "text/html; charset=utf-8" } });
}
