import "server-only";
import { button, heading, sendEmail } from "./email";
import { env } from "./env";
import { escapeHtml } from "./rate-limit";

const first = (name?: string | null) => escapeHtml((name ?? "").trim().split(/\s+/)[0] || "there");
const p = (t: string) => `<p style="margin:0 0 14px;">${t}</p>`;
const small = (t: string) => `<p style="margin:20px 0 0;font-size:13px;color:#8a8a94;">${t}</p>`;

export function verifyEmail(user: { name?: string | null; email: string }, url: string) {
  return sendEmail(
    user.email,
    "Confirm your email for Flimza",
    heading("Confirm your email") + p(`Hi ${first(user.name)}, tap the button to confirm this is your email. It keeps your account safe and lets us reach you if you ever lose your password.`) + button("Confirm email", url) + small("The link works for 24 hours. If you didn't create a Flimza account, you can ignore this email."),
    { preheader: "One tap to confirm your email.", sender: "system" },
  );
}

export function resetPasswordEmail(user: { name?: string | null; email: string }, url: string) {
  return sendEmail(
    user.email,
    "Reset your Flimza password",
    heading("Reset your password") + p(`Hi ${first(user.name)}, we got a request to reset your password. Tap the button to choose a new one.`) + button("Choose a new password", url) + small("The link works for one hour. If you didn't ask for this, ignore this email and your password stays the same."),
    { preheader: "Choose a new password. The link works for one hour.", sender: "system" },
  );
}

export function magicLinkEmail(email: string, url: string) {
  return sendEmail(
    email,
    "Your Flimza sign-in link",
    heading("Sign in to Flimza") + p("Tap the button to sign in. No password needed.") + button("Sign in", url) + small("The link works once, for 15 minutes. If you didn't ask for it, you can ignore this email."),
    { preheader: "Tap to sign in. The link works for 15 minutes.", sender: "system" },
  );
}

export function passwordChangedEmail(user: { name?: string | null; email: string }) {
  return sendEmail(
    user.email,
    "Your Flimza password was changed",
    heading("Password changed") + p(`Hi ${first(user.name)}, the password for your Flimza account was just changed and every other device was signed out.`) + p(`If this wasn't you, <a href="${env.appUrl}/forgot-password" style="color:#8db2ff;">reset your password</a> right away and <a href="${env.appUrl}/support" style="color:#8db2ff;">tell us</a>.`),
    { preheader: "Your password was just changed.", sender: "system" },
  );
}

export function welcomeEmail(user: { name?: string | null; email: string }) {
  return sendEmail(
    user.email,
    "Welcome to Flimza",
    heading(`Welcome, ${first(user.name)}`) + p("Your email is confirmed and your account is ready. Every series starts with free episodes, and your welcome coins are already in your wallet.") + button("Start watching", `${env.appUrl}/`) + p("I'm George, and I started Flimza. If anything feels off or you have an idea, just reply. I read every email.") + small("George, founder of Flimza"),
    { preheader: "Your account is ready. Start watching." },
  );
}
