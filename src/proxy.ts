import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { SRC_COOKIE, device, isBot, place, sendTelegram, sourceLabel, telegramOn, tg } from "@/lib/telegram";

// visitor alerts: at most 20 a minute per server instance, under Telegram's per-group limit
let windowStart = 0;
let windowCount = 0;
const underCap = () => {
  const now = Date.now();
  if (now - windowStart > 60_000) {
    windowStart = now;
    windowCount = 0;
  }
  return ++windowCount <= 20;
};

const prod = process.env.NODE_ENV === "production";

// What the browser may load. Video and artwork can live on any https host the Theater Suite links to.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${prod ? "" : " 'unsafe-eval'"} https://*.posthog.com`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob: https:",
  "font-src 'self' data:",
  `connect-src 'self' https:${prod ? "" : " ws: wss:"}`,
  "worker-src 'self' blob:",
  "frame-src 'self' https://js.stripe.com https://checkout.stripe.com",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://checkout.stripe.com https://billing.stripe.com",
  ...(prod ? ["upgrade-insecure-requests"] : []),
].join("; ");

// Webhooks are called by Stripe and RevenueCat from their own servers, with their own signatures.
const WEBHOOKS = ["/api/stripe/webhook", "/api/revenuecat"];

export function proxy(req: NextRequest, ev: NextFetchEvent) {
  const { pathname } = req.nextUrl;

  // Other websites can't post to our API with a visitor's cookies (cross-site request forgery).
  if (pathname.startsWith("/api/") && !["GET", "HEAD", "OPTIONS"].includes(req.method) && !WEBHOOKS.some((w) => pathname.startsWith(w))) {
    const origin = req.headers.get("origin");
    const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
    let from = "";
    try {
      from = origin ? new URL(origin).host : "";
    } catch {
      from = "invalid";
    }
    if (origin && host && from !== host) return new NextResponse("Forbidden", { status: 403 });
  }

  const res = NextResponse.next();
  const h = res.headers;
  h.set("Content-Security-Policy", csp);
  h.set("X-Frame-Options", "DENY");
  h.set("X-Content-Type-Options", "nosniff");
  h.set("Referrer-Policy", "strict-origin-when-cross-origin");
  h.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=(self \"https://checkout.stripe.com\"), usb=()");
  h.set("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
  if (prod) h.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");

  // New visit = a full page load (not an in-app navigation) without this browser session's marker cookie.
  // Done here, on the server, so it works on every phone and browser without depending on page scripts.
  const ua = req.headers.get("user-agent") ?? "";
  const doc = req.method === "GET" && (req.headers.get("sec-fetch-dest") === "document" || (req.headers.get("accept") ?? "").includes("text/html")) && !req.headers.get("rsc") && !req.headers.get("next-router-prefetch") && !req.headers.get("purpose");
  if (doc && !pathname.startsWith("/api/") && !/^\/(admin|studio)(\/|$)/.test(pathname) && !req.cookies.get("flz_vs") && !isBot(ua)) {
    res.cookies.set("flz_vs", "1", { httpOnly: true, sameSite: "lax", secure: prod, path: "/" }); // session cookie: ends when the browser closes
    const q = req.nextUrl.searchParams;
    const ref = req.headers.get("referer") ?? "";
    const src = { ref, utm_source: q.get("utm_source") ?? undefined, utm_medium: q.get("utm_medium") ?? undefined, utm_campaign: q.get("utm_campaign") ?? undefined, landing: pathname.slice(0, 120) };
    if (!req.cookies.get(SRC_COOKIE)) res.cookies.set(SRC_COOKIE, JSON.stringify(src), { httpOnly: true, sameSite: "lax", secure: prod, maxAge: 60 * 60 * 24 * 30, path: "/" });
    if (telegramOn() && underCap()) {
      ev.waitUntil(
        sendTelegram(
          [
            "👀 <b>New visitor on Flimza</b>",
            "",
            `📍 ${tg(place(req.headers))}`,
            `🔗 From: <b>${tg(sourceLabel(src))}</b>`,
            `🛬 Landed on: <code>${tg(pathname)}</code>`,
            tg(device(ua)),
            `🕒 ${new Date().toLocaleString("en-GB", { timeZone: "UTC", dateStyle: "medium", timeStyle: "short" })} UTC`,
          ].join("\n"),
        ).then(() => undefined),
      );
    }
  }
  return res;
}

export const config = {
  // pages and API routes; static build files and uploaded media keep their own headers
  matcher: ["/((?!_next/static|_next/image|media/|favicon.ico|samples/).*)"],
};
