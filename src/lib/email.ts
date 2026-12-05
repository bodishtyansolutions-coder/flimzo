import "server-only";
import { env } from "./env";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Flimza's email frame: dark, simple, readable in every mail app (tables + inline styles only). */
export function layout(body: string, opts: { preheader?: string; unsubscribeUrl?: string } = {}) {
  const site = env.appUrl.replace(/\/$/, "");
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark light"><title>Flimza</title></head>
<body style="margin:0;padding:0;background:#000;color:#e9e9ee;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;">
${opts.preheader ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(opts.preheader)}</div>` : ""}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#000;"><tr><td align="center" style="padding:40px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;">
<tr><td style="padding:0 4px 28px;font-size:26px;font-weight:700;letter-spacing:-0.04em;color:#fff;">flimza</td></tr>
<tr><td style="background:#0b0b0e;border:1px solid #1d1d22;border-radius:20px;padding:36px 32px;font-size:15px;line-height:1.6;color:#d6d6dc;">${body}</td></tr>
<tr><td style="padding:24px 4px 0;font-size:12px;line-height:1.6;color:#6b6b74;">
CarrieX Labs LLC · 1012 Marquez Place, Ste. 106-B, Santa Fe, NM 87505, United States<br>
${opts.unsubscribeUrl ? `You're getting this because you have a Flimza account. <a href="${opts.unsubscribeUrl}" style="color:#6b6b74;">Unsubscribe from these emails</a><br>` : ""}<a href="${site}/help" style="color:#6b6b74;">Help center</a> · <a href="${site}/privacy" style="color:#6b6b74;">Privacy</a> · <a href="${site}/account/settings" style="color:#6b6b74;">Email settings</a>
</td></tr></table></td></tr></table></body></html>`;
}

/** A big blue button that also works in Outlook. */
export function button(label: string, url: string) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:28px 0;"><tr><td style="border-radius:12px;background:#0057ff;"><a href="${url}" style="display:inline-block;padding:14px 28px;font-size:15px;font-weight:600;color:#fff;text-decoration:none;border-radius:12px;">${esc(label)}</a></td></tr></table>
<p style="margin:0;font-size:12px;color:#6b6b74;">Button not working? Paste this link into your browser:<br><a href="${url}" style="color:#8db2ff;word-break:break-all;">${esc(url)}</a></p>`;
}

export const heading = (t: string) => `<h1 style="margin:0 0 16px;font-size:24px;line-height:1.2;font-weight:650;letter-spacing:-0.03em;color:#fff;">${esc(t)}</h1>`;

const toText = (html: string) =>
  html
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, (_, u, t) => `${t.replace(/<[^>]+>/g, "")} (${u})`)
    .replace(/<\/(p|h1|tr|div)>|<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n\s*\n+/g, "\n\n")
    .trim();

/**
 * Sends one email through Resend. Without RESEND_API_KEY the email is printed to the server log instead,
 * so sign-up and password reset can be tried locally. Plain HTML fragments get the Flimza frame automatically.
 */
/** Who an email comes from: "system" = no-reply (codes and links), "personal" = George, "support" = the support desk. */
export type Sender = "system" | "personal" | "support";

export async function sendEmail(to: string, subject: string, html: string, opts: { preheader?: string; replyTo?: string; sender?: Sender; unsubscribeUrl?: string } = {}) {
  const sender = opts.sender ?? "personal";
  const from = sender === "system" ? env.emailFrom : sender === "support" ? env.emailFromSupport : env.emailFromPersonal;
  const replyTo = opts.replyTo ?? (sender === "system" ? env.emailReplyTo : undefined);
  const full = /<html[\s>]/i.test(html) ? html : layout(html, opts);
  if (!env.resendKey) {
    if (process.env.NODE_ENV === "production") console.warn("[flimza:email] RESEND_API_KEY is not set: email not sent", { to: to.replace(/(.).+@/, "$1***@"), subject });
    else console.log(`\n[flimza:email] From: ${from}\nTo: ${to}\nSubject: ${subject}\n${toText(html)}\n`);
    return { ok: false as const, skipped: true, error: "RESEND_API_KEY is not set" };
  }
  const { Resend } = await import("resend");
  const resend = new Resend(env.resendKey);
  const { error } = await resend.emails.send({ from, to, subject, html: full, text: toText(html) + (opts.unsubscribeUrl ? `\n\n--\nUnsubscribe: ${opts.unsubscribeUrl}\nCarrieX Labs LLC, 1012 Marquez Place, Ste. 106-B, Santa Fe, NM 87505, United States` : ""), ...(replyTo ? { replyTo } : {}), ...(opts.unsubscribeUrl ? { headers: { "List-Unsubscribe": `<${opts.unsubscribeUrl}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } } : {}) });
  if (error) {
    console.error("[flimza:email] send failed", error.name, error.message);
    return { ok: false as const, error: error.message };
  }
  return { ok: true as const };
}
