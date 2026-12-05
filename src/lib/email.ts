import "server-only";
import { env } from "./env";

export async function sendEmail(to: string, subject: string, html: string) {
  if (!env.resendKey) {
    console.log(`\n[flimzo:email] To: ${to}\nSubject: ${subject}\n${html.replace(/<[^>]+>/g, " ")}\n`);
    return;
  }
  const { Resend } = await import("resend");
  const resend = new Resend(env.resendKey);
  await resend.emails.send({ from: env.emailFrom, to, subject, html });
}
