// server code only: used by API routes and the proxy

/**
 * Owner alerts in a Telegram group. Set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID; without them nothing is sent.
 * Messages never contain IP addresses: location is the city/country Vercel derives at the edge.
 */
const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const CHAT = process.env.TELEGRAM_CHAT_ID || "@flimzaalerts";

export const telegramOn = () => Boolean(TOKEN && CHAT);

export const tg = (s: string) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);

export async function sendTelegram(html: string): Promise<{ ok: boolean; error?: string }> {
  if (!TOKEN || !CHAT) return { ok: false, error: "TELEGRAM_BOT_TOKEN is not set" };
  try {
    const r = await fetch(`https://api.telegram.org/bot${TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ chat_id: CHAT, text: html, parse_mode: "HTML", link_preview_options: { is_disabled: true } }),
      signal: AbortSignal.timeout(4000),
    });
    if (r.ok) return { ok: true };
    const error = (await r.text()).slice(0, 300);
    console.error("[flimza:telegram]", r.status, error);
    return { ok: false, error };
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    console.error("[flimza:telegram]", error);
    return { ok: false, error };
  }
}

const flag = (cc: string) => (/^[A-Z]{2}$/.test(cc) ? String.fromCodePoint(...[...cc].map((c) => 0x1f1a5 + c.charCodeAt(0))) : "🌍");
const countryName = (cc: string) => {
  try {
    return new Intl.DisplayNames(["en"], { type: "region" }).of(cc) ?? cc;
  } catch {
    return cc;
  }
};

/** "🇷🇴 Bucharest, Romania" from Vercel's geo headers. */
export function place(h: Headers) {
  const cc = (h.get("x-vercel-ip-country") ?? "").toUpperCase();
  const city = decodeURIComponent(h.get("x-vercel-ip-city") ?? "");
  if (!cc) return "🌍 Unknown location";
  return `${flag(cc)} ${[city, countryName(cc)].filter(Boolean).join(", ")}`;
}

export function device(ua: string) {
  const os = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android" : /Mac OS X/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Windows" : /Linux/.test(ua) ? "Linux" : "Other";
  const br = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /SamsungBrowser/.test(ua) ? "Samsung Internet" : /CriOS|Chrome\//.test(ua) ? "Chrome" : /FxiOS|Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Browser";
  const icon = /iPhone|Android/.test(ua) && !/iPad/.test(ua) ? "📱" : /iPad/.test(ua) ? "📟" : "💻";
  return `${icon} ${os} · ${br}`;
}

export const isBot = (ua: string) => !ua || /bot|crawl|spider|slurp|preview|facebookexternalhit|headless|lighthouse|monitor|curl|wget|python|axios|node-fetch|vercel/i.test(ua);

/** Where a visitor came from: utm source/campaign if present, else the referring site, else direct. */
export function sourceLabel(src: { ref?: string; utm_source?: string; utm_medium?: string; utm_campaign?: string; partner?: string }) {
  if (src.utm_source) return [src.utm_source, src.utm_medium, src.utm_campaign].filter(Boolean).join(" / ");
  if (src.ref) {
    try {
      const host = new URL(src.ref).hostname.replace(/^www\./, "");
      if (!/(^|\.)flimza\.com$/.test(host)) return host;
    } catch {}
  }
  return "Direct / typed URL";
}

export const SRC_COOKIE = "flz_src";

/** One owner alert: a bold headline, labelled lines, and an admin link. Never throws. */
export async function ownerAlert(headline: string, lines: (string | false | null | undefined)[], path?: string) {
  if (!telegramOn()) return;
  const site = (process.env.NEXT_PUBLIC_APP_URL ?? "https://www.flimza.com").replace(/\/$/, "");
  const body = [`<b>${tg(headline)}</b>`, "", ...lines.filter((l): l is string => typeof l === "string" && l !== ""), path ? `\n👉 <a href="${site}${path}">Open in admin</a>` : ""].join("\n");
  await sendTelegram(body).catch(() => {});
}

export const money = (cents: number, cur = "usd") => new Intl.NumberFormat("en-US", { style: "currency", currency: cur.toUpperCase() }).format(cents / 100);
