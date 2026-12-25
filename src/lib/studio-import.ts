import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import type { ZodError } from "zod";
import { tooMany } from "./rate-limit";

const digest = (s: string) => createHash("sha256").update(s).digest();

/** The studio app signs in with a shared secret. Returns the refusal to send back, or null when the call may go on. */
export async function refuseStudio(req: Request): Promise<Response | null> {
  const secret = process.env.STUDIO_IMPORT_SECRET ?? "";
  if (secret.length < 32) return Response.json({ error: "Sending from the studio is off. Set STUDIO_IMPORT_SECRET (32 or more characters) on the site." }, { status: 503 });
  const given = req.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  if (timingSafeEqual(digest(given), digest(secret))) return null;
  if (await tooMany("studio-import", 20, 900)) return Response.json({ error: "Too many tries. Wait 15 minutes." }, { status: 429 });
  return Response.json({ error: "The studio secret doesn't match the site's" }, { status: 401 });
}

export function badInput(e: ZodError) {
  const i = e.issues[0];
  return Response.json({ error: `${i.path.length ? `${i.path.join(".")}: ` : ""}${i.message}` }, { status: 400 });
}
