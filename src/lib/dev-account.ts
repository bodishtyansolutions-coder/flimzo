import "server-only";
import { eq } from "drizzle-orm";
import { auth } from "./auth";
import { getDb, schema } from "./db";

/**
 * Local development only: makes sure the owner's test login exists so the app
 * can be tried before Supabase is connected. Never runs in production.
 * Change it with DEV_OWNER_EMAIL / DEV_OWNER_PASSWORD in .env.local.
 */
const EMAIL = (process.env.DEV_OWNER_EMAIL ?? "").toLowerCase();
const PASSWORD = process.env.DEV_OWNER_PASSWORD ?? "1234";
const NAME = process.env.DEV_OWNER_NAME ?? "George";

let done: Promise<void> | null = null;

export function ensureDevAccount() {
  if (process.env.NODE_ENV === "production" || !EMAIL || !PASSWORD) return Promise.resolve();
  done ??= (async () => {
    const db = await getDb();
    const ctx = await auth.$context;
    const hash = await ctx.password.hash(PASSWORD);
    let [u] = await db.select().from(schema.user).where(eq(schema.user.email, EMAIL));
    if (!u) {
      const created = await ctx.internalAdapter.createUser({ email: EMAIL, name: NAME, emailVerified: true }, { method: "email-password" } as never);
      [u] = await db.select().from(schema.user).where(eq(schema.user.id, created.id));
    }
    await db.update(schema.user).set({ role: "admin", banned: false, emailVerified: true }).where(eq(schema.user.id, u.id));
    const accounts = await ctx.internalAdapter.findAccounts(u.id);
    const cred = accounts.find((a) => a.providerId === "credential");
    if (cred) await ctx.internalAdapter.updatePassword(u.id, hash);
    else await ctx.internalAdapter.linkAccount({ userId: u.id, providerId: "credential", accountId: u.id, password: hash });
  })().catch((e) => {
    done = null;
    console.error("[flimzo] dev account setup failed", e);
  });
  return done;
}
