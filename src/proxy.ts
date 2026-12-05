import { NextResponse, type NextRequest } from "next/server";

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

export function proxy(req: NextRequest) {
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
  return res;
}

export const config = {
  // pages and API routes; static build files and uploaded media keep their own headers
  matcher: ["/((?!_next/static|_next/image|media/|favicon.ico|samples/).*)"],
};
