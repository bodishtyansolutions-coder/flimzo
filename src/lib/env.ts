export const env = {
  appUrl: process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
  stripeSecret: process.env.STRIPE_SECRET_KEY,
  stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET,
  deepseekKey: process.env.DEEPSEEK_API_KEY,
  deepseekModel: process.env.DEEPSEEK_MODEL ?? "deepseek-chat",
  deepseekBaseUrl: process.env.DEEPSEEK_BASE_URL ?? "https://api.deepseek.com",
  resendKey: process.env.RESEND_API_KEY,
  emailFrom: process.env.EMAIL_FROM ?? "Flimzo <hello@flimzo.com>",
  posthogKey: process.env.NEXT_PUBLIC_POSTHOG_KEY,
  posthogHost: process.env.NEXT_PUBLIC_POSTHOG_HOST ?? "https://us.i.posthog.com",
  posthogPersonalKey: process.env.POSTHOG_PERSONAL_API_KEY,
  posthogProjectId: process.env.POSTHOG_PROJECT_ID,
  adminEmails: (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean),
  google: process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET,
  apple: process.env.APPLE_CLIENT_ID && process.env.APPLE_CLIENT_SECRET,
};

export const COMPANY = {
  brand: "Flimzo",
  legalName: "CarrieX Labs LLC",
  address: ["1012 Marquez Place, Ste. 106-B", "Santa Fe, NM 87505", "United States"],
  domain: "flimzo.com",
  supportEmail: "support@flimzo.com",
  privacyEmail: "privacy@flimzo.com",
  legalEmail: "legal@flimzo.com",
};
