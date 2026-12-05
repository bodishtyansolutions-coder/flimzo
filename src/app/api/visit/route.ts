import { cookies, headers } from "next/headers";
import { hit, clientIp, readJson } from "@/lib/rate-limit";
import { SRC_COOKIE, device, isBot, place, sendTelegram, sourceLabel, telegramOn, tg } from "@/lib/telegram";

const clip = (v: unknown, n = 200) => (typeof v === "string" ? v.slice(0, n) : undefined);

/** One ping per new browser session: records first-touch source and alerts the owner's Telegram group. */
export async function POST(req: Request) {
  try {
    const h = await headers();
    const ua = h.get("user-agent") ?? "";
    if (isBot(ua)) return new Response(null, { status: 204 });
    const b = await readJson<Record<string, unknown>>(req, 2_048);
    if (!b) return new Response(null, { status: 204 });
    const src = { ref: clip(b.ref), utm_source: clip(b.utm_source, 60), utm_medium: clip(b.utm_medium, 60), utm_campaign: clip(b.utm_campaign, 80), landing: clip(b.path, 120) };

    // first-touch source, read again at sign-up (no identifier inside)
    const jar = await cookies();
    if (!jar.get(SRC_COOKIE)) jar.set(SRC_COOKIE, JSON.stringify(src), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 60 * 60 * 24 * 30, path: "/" });

    // the same network counts once every 6 hours, and the group gets at most 60 visitor alerts an hour
    if (!telegramOn() || !(await hit(`visit:${await clientIp()}`, 1, 6 * 3600)).ok || !(await hit("visit:all", 60, 3600)).ok) return new Response(null, { status: 204 });

    await sendTelegram(
      [
        "👀 <b>New visitor on Flimza</b>",
        "",
        `📍 ${tg(place(h))}`,
        `🔗 From: <b>${tg(sourceLabel(src))}</b>`,
        `🛬 Landed on: <code>${tg(src.landing || "/")}</code>`,
        `${tg(device(ua))}`,
        `🕒 ${new Date().toLocaleString("en-GB", { timeZone: "UTC", dateStyle: "medium", timeStyle: "short" })} UTC`,
      ].join("\n"),
    );
  } catch (e) {
    console.error("[flimza:visit]", e);
  }
  return new Response(null, { status: 204 });
}
