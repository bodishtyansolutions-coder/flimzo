import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { getViewer } from "@/lib/session";
import { device, place, sendTelegram, tg } from "@/lib/telegram";

/** Admin only: sends one sample visitor alert and one sample sign-up alert, and reports what Telegram answered. */
export async function GET() {
  const v = await getViewer();
  if (!v || v.role !== "admin") return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  const h = await headers();
  const where = tg(place(h));
  const dev = tg(device(h.get("user-agent") ?? ""));
  const visit = await sendTelegram(["🧪 <b>Test</b> · 👀 <b>New visitor on Flimza</b>", "", `📍 ${where}`, "🔗 From: <b>google.com</b>", "🛬 Landed on: <code>/</code>", dev].join("\n"));
  const signup = await sendTelegram(["🧪 <b>Test</b> · 🎉 <b>New sign-up on Flimza</b>", "", `👤 <b>${tg(v.name ?? "Test user")}</b>`, "🔐 Email sign-in link", "", `📍 ${where}`, "🔗 Came from: <b>instagram.com</b>", dev].join("\n"));
  return NextResponse.json({ visit, signup });
}
