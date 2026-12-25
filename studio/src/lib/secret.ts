import "server-only";
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

function master() {
  const s = process.env.STUDIO_SECRET;
  if (s && s.length >= 32) return s;
  if (process.env.NODE_ENV === "production") throw new Error("STUDIO_SECRET must be set (32+ random characters).");
  return "studio-local-only-secret-not-for-online-use";
}
const encryptionKey = () => createHash("sha256").update(`keys:${master()}`).digest();

/** AES-256-GCM. `context` ties the text to one provider, so saved values cannot be swapped around. */
export function seal(plain: string, context: string) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", encryptionKey(), iv).setAAD(Buffer.from(context));
  const body = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString("base64");
}

export function unseal(sealed: string, context: string) {
  const b = Buffer.from(sealed, "base64");
  const d = createDecipheriv("aes-256-gcm", encryptionKey(), b.subarray(0, 12)).setAAD(Buffer.from(context));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8");
}

export function hashPassword(password: string) {
  const salt = randomBytes(16);
  return `${salt.toString("base64")}.${scryptSync(password, salt, 64).toString("base64")}`;
}

export function checkPassword(password: string, stored: string) {
  const [salt, hash] = stored.split(".").map((p) => Buffer.from(p, "base64"));
  return timingSafeEqual(scryptSync(password, salt, 64), hash);
}

export const tokenHash = (token: string) => createHmac("sha256", master()).update(token).digest("hex");
export const newToken = () => randomBytes(32).toString("base64url");

export function sameText(a: string, b: string) {
  return timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());
}
