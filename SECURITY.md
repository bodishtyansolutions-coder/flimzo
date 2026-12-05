# Flimza security

What protects the platform, and what to switch on when it goes live.

## Built in

- **Logins:** password guessing is capped (8 sign-in tries a minute, 10 sign-ups and 5 reset emails an hour per address). Passwords 8 to 128 characters, all sessions end after a password reset, secure cookies on https.
- **Admin access:** only emails in `ADMIN_EMAILS` become admins on the live site. Every admin page, server action and admin API checks the role again on the server. Banned accounts are logged out everywhere.
- **Secrets:** the live site will not start without a real `BETTER_AUTH_SECRET`. Keys live only in `.env.local` / the host's settings, never in the browser.
- **Payments:** Stripe and RevenueCat webhooks are signature-checked; prices come from the server, never the browser. The free test checkout is off in production.
- **Spam and floods:** limits on support chat (and its reply assistant), partner clicks, invite codes, analytics events, partner applications, checkout and the parental PIN. Request bodies are size-capped.
- **Browser protection:** Content Security Policy, no framing (clickjacking), HSTS, nosniff, strict referrer, camera/mic/location off, cross-site API posts refused, open redirects blocked, user text escaped in emails.
- **Uploads:** admin only, type and size checked while streaming, safe file names, served sandboxed so a file can never run as a page.
- **Database:** every query goes through the ORM with parameters (no SQL injection); the database is only reachable from the server.

## Before launch

1. Put the site behind **Cloudflare** (free plan) or deploy on **Vercel**, and turn on its firewall / "Bot Fight Mode". This is what keeps the site up under a large attack (DDoS); no app code can do that alone.
2. Set `BETTER_AUTH_SECRET`, `ADMIN_EMAILS`, `TRUSTED_IP_HEADER` (Cloudflare: `cf-connecting-ip`), Stripe keys and `STRIPE_WEBHOOK_SECRET`.
3. In Supabase: strong database password, turn on RLS for all tables (the app uses the server connection, so nothing breaks), and never use the service key in the browser.
4. Turn on 2-step login for the Stripe, Supabase, Cloudflare/Vercel, GitHub, Resend and domain registrar accounts.
5. Keep Next.js and packages updated (`npm outdated`, `npm audit`) once a month.
