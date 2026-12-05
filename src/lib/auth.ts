import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { eq, sql } from "drizzle-orm";
import { dbHandle, getDb, schema } from "./db";
import { env } from "./env";
import { magicLink } from "better-auth/plugins";
import { magicLinkEmail, passwordChangedEmail, resetPasswordEmail, verifyEmail, welcomeEmail } from "./auth-emails";
import { WELCOME_BONUS } from "./products";
import { authRateLimitStorage } from "./rate-limit";

const prod = process.env.NODE_ENV === "production";
const secret = process.env.BETTER_AUTH_SECRET;
// never run a live site on the built-in development secret: anyone could forge logins with it
if (prod && (!secret || secret.length < 32)) throw new Error("BETTER_AUTH_SECRET must be set (32+ random characters) in production.");
const ipHeader = process.env.TRUSTED_IP_HEADER;

function code() {
  const a = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from(crypto.getRandomValues(new Uint8Array(7)), (b) => a[b % a.length]).join("");
}

export const auth = betterAuth({
  appName: "Flimza",
  baseURL: env.appUrl,
  secret: secret ?? "flimza-local-dev-secret-change-me-0123456789",
  // The site's own URL plus the addresses Vercel serves it from (production alias, branch and deploy URLs)
  trustedOrigins: [
    ...new Set(
      [env.appUrl, ...[process.env.VERCEL_PROJECT_PRODUCTION_URL, process.env.VERCEL_BRANCH_URL, process.env.VERCEL_URL].filter(Boolean).map((h) => `https://${h}`)].map((u) => u.replace(/\/$/, "")),
    ),
  ],
  // stops password guessing and sign-up floods (Better Auth turns this off in development by default)
  rateLimit: {
    // on for live sites; locally only with AUTH_RATE_LIMIT=1 so testing logins isn't blocked
    enabled: prod || process.env.AUTH_RATE_LIMIT === "1",
    // shared across server instances when the site runs on Supabase / Postgres
    customStorage: authRateLimitStorage,
    window: 60,
    max: 120,
    customRules: {
      "/sign-in/email": { window: 60, max: 8 },
      "/sign-up/email": { window: 3600, max: 10 },
      "/request-password-reset": { window: 3600, max: 5 },
      "/forget-password": { window: 3600, max: 5 },
      "/reset-password": { window: 600, max: 10 },
      "/change-password": { window: 600, max: 10 },
      "/sign-in/magic-link": { window: 600, max: 5 },
      "/send-verification-email": { window: 600, max: 3 },
      "/get-session": false,
    },
  },
  advanced: {
    useSecureCookies: prod,
    ...(ipHeader ? { ipAddress: { ipAddressHeaders: [ipHeader] } } : {}),
  },
  database: drizzleAdapter(dbHandle(), {
    provider: "pg",
    schema: { user: schema.user, session: schema.session, account: schema.account, verification: schema.verification },
  }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    revokeSessionsOnPasswordReset: true,
    resetPasswordTokenExpiresIn: 60 * 60,
    sendResetPassword: async ({ user, url }) => {
      await resetPasswordEmail(user, url);
    },
    onPasswordReset: async ({ user }) => {
      await passwordChangedEmail(user);
    },
  },
  // Every new email account gets a confirmation link. Watching isn't blocked while it's unconfirmed.
  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    expiresIn: 60 * 60 * 24,
    sendVerificationEmail: async ({ user, url }) => {
      await verifyEmail(user, url);
    },
    afterEmailVerification: async (user) => {
      await welcomeEmail(user);
    },
  },
  socialProviders: {
    ...(env.google
      ? { google: { clientId: process.env.GOOGLE_CLIENT_ID!, clientSecret: process.env.GOOGLE_CLIENT_SECRET! } }
      : {}),
    ...(env.apple
      ? { apple: { clientId: process.env.APPLE_CLIENT_ID!, clientSecret: process.env.APPLE_CLIENT_SECRET! } }
      : {}),
  },
  user: {
    additionalFields: {
      role: { type: "string", defaultValue: "viewer", input: false },
      banned: { type: "boolean", defaultValue: false, input: false },
      referralCode: { type: "string", required: false, input: false },
      referredBy: { type: "string", required: false, input: false },
    },
  },
  session: { expiresIn: 60 * 60 * 24 * 30, cookieCache: { enabled: true, maxAge: 60 } },
  databaseHooks: {
    user: {
      create: {
        before: async (u) => {
          const db = await getDb();
          const email = u.email.toLowerCase();
          let role = "viewer";
          if (env.adminEmails.includes(email)) role = "admin";
          else if (env.adminEmails.length === 0 && !prod) {
            // development only: the first account becomes the owner. Live sites use ADMIN_EMAILS.
            const [{ n }] = await db
              .select({ n: sql<number>`count(*)::int` })
              .from(schema.user)
              .where(eq(schema.user.role, "admin"));
            if (Number(n) === 0) role = "admin";
          }
          return { data: { ...u, role, referralCode: code() } };
        },
        after: async (u, ctx) => {
          const db = await getDb();
          await db.insert(schema.wallet).values({ userId: u.id, bonusCoins: WELCOME_BONUS }).onConflictDoNothing();
          await db.insert(schema.coinTx).values({
            userId: u.id,
            amount: WELCOME_BONUS,
            bucket: "bonus",
            kind: "welcome",
            note: "Welcome to Flimza",
          });
          await db.insert(schema.event).values({ userId: u.id, name: "signed_up", props: {} });
          // partner program: tie the viewer to the partner whose page or link they came from
          const cookie = ctx?.headers?.get("cookie") ?? ctx?.request?.headers.get("cookie");
          await (await import("./affiliate")).attributeSignup(u.id, cookie).catch((e) => console.error("affiliate attribution", e));
          await signupAlert(u, ctx).catch((e) => console.error("signup alert", e));
          // accounts created through a sign-in link are already confirmed and never pass afterEmailVerification
          if (u.emailVerified) await welcomeEmail(u).catch((e) => console.error("welcome email", e));
        },
      },
    },
  },
  plugins: [
    // passwordless sign-in: a one-time link by email, valid for 15 minutes
    magicLink({
      expiresIn: 60 * 15,
      sendMagicLink: async ({ email, url }) => {
        await magicLinkEmail(email, url);
      },
    }),
    nextCookies(),
  ],
});

export type Session = typeof auth.$Infer.Session;

/** Telegram alert for the owner: who signed up, how, from where. */
async function signupAlert(u: { id: string; name?: string | null; email: string; emailVerified?: boolean }, ctx: unknown) {
  const t = await import("./telegram");
  if (!t.telegramOn()) return;
  const c = ctx as { headers?: Headers; request?: Request; path?: string } | null | undefined;
  const h = c?.headers ?? c?.request?.headers ?? new Headers();
  const cookie = h.get("cookie") ?? "";
  const read = (name: string) => {
    const m = cookie.match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`));
    return m ? decodeURIComponent(m[1]) : "";
  };
  let src: Record<string, string> = {};
  try {
    src = JSON.parse(read(t.SRC_COOKIE) || "{}");
  } catch {}
  const path = c?.path ?? "";
  const method = path.includes("magic-link") ? "Email sign-in link" : path.includes("callback") || path.includes("social") ? "Google" : "Email + password";
  const db = await getDb();
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(schema.user);
  const partner = read("flz_aff") ? (await db.select({ handle: schema.affiliate.handle }).from(schema.affiliate).where(eq(schema.affiliate.id, read("flz_aff"))))[0]?.handle : undefined;
  await t.sendTelegram(
    [
      "🎉 <b>New sign-up on Flimza</b>",
      "",
      `👤 <b>${t.tg(u.name?.trim() || "No name")}</b>`,
      `✉️ ${t.tg(u.email)}`,
      `🔐 ${method}`,
      "",
      `📍 ${t.tg(t.place(h))}`,
      `🔗 Came from: <b>${t.tg(t.sourceLabel(src))}</b>`,
      src.landing ? `🛬 First page: <code>${t.tg(src.landing)}</code>` : "",
      partner ? `🤝 Partner: @${t.tg(partner)}` : "",
      t.tg(t.device(h.get("user-agent") ?? "")),
      "",
      `📈 Total accounts: <b>${n}</b>`,
    ].filter((l, i, a) => l !== "" || (a[i - 1] ?? "") !== "").join("\n"),
  );
}
