import "server-only";
import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb, schema as s } from "./db";

export const MATURITY = ["7+", "13+", "16+", "18+"] as const;
export const maturityRank = (m: string) => Math.max(0, MATURITY.indexOf(m as (typeof MATURITY)[number]));

export const DEFAULT_PREFS = {
  autoplayNext: true,
  autoplayPreviews: true,
  subtitles: null as boolean | null,
  dataSaver: false,
  emailNewEpisodes: true,
  emailOffers: false,
  emailFounder: true,
  avatar: "blue",
  language: "en",
  subtitleLanguage: "en",
  maturityLimit: "18+",
  pinHash: null as string | null,
};

export async function getPrefs(userId: string) {
  const db = await getDb();
  const [p] = await db.select().from(s.prefs).where(eq(s.prefs.userId, userId));
  return p ?? { userId, ...DEFAULT_PREFS };
}

export const hashPin = (uid: string, pin: string) => createHash("sha256").update(`${uid}:${pin}`).digest("hex");
export const pinPassToken = (uid: string, pinHash: string) => hashPin(uid, "ok:" + pinHash).slice(0, 24);

/** True when the viewer's parental limit blocks this rating and they haven't entered the PIN recently. */
export function blockedByParental(p: { maturityLimit: string; pinHash: string | null; userId: string }, rating: string, pinCookie?: string) {
  if (!p.pinHash || maturityRank(rating) <= maturityRank(p.maturityLimit)) return false;
  return pinCookie !== pinPassToken(p.userId, p.pinHash);
}
