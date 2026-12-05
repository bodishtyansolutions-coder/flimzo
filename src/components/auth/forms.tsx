"use client";
import Link from "next/link";
import { safePath } from "@/lib/utils";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { motion } from "motion/react";
import { ArrowRight, Eye, EyeOff, Loader2 } from "@/components/icons";
import { authClient } from "@/lib/auth-client";
import { track } from "../analytics";

function Field({ label, type = "text", name, autoComplete, required = true, defaultValue }: { label: string; type?: string; name: string; autoComplete?: string; required?: boolean; defaultValue?: string }) {
  const [show, setShow] = useState(false);
  const isPw = type === "password";
  return (
    <label className="block">
      <span className="mb-2 block font-mono text-[11px] uppercase tracking-[0.12em] text-white/45">{label}</span>
      <div className="relative">
        <input className="input-line pr-11" type={isPw && show ? "text" : type} name={name} autoComplete={autoComplete} required={required} defaultValue={defaultValue} minLength={isPw && autoComplete === "new-password" ? 8 : undefined} />
        {isPw && (
          <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-3 top-1/2 -translate-y-1/2 text-mute hover:text-white" aria-label={show ? "Hide password" : "Show password"}>
            {show ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        )}
      </div>
    </label>
  );
}

function ErrorText({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="rounded-[12px] border border-bad/30 bg-bad/10 px-4 py-3 text-sm text-bad">
      {text}
    </motion.p>
  );
}

export function LoginForm() {
  const router = useRouter();
  const next = safePath(useSearchParams().get("next"));
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<"password" | "link">("password");
  const [sentTo, setSentTo] = useState<string | null>(null);
  if (sentTo)
    return (
      <div className="hairline rounded-[16px] p-6 text-center">
        <p className="font-semibold">Check your inbox</p>
        <p className="mt-2 text-sm text-mute">We sent a sign-in link to <span className="text-white">{sentTo}</span>. It works once, for 15 minutes.</p>
        <button type="button" onClick={() => { setSentTo(null); setMode("password"); }} className="mt-4 text-[13px] text-white/55 underline-offset-4 hover:text-white hover:underline">Use my password instead</button>
      </div>
    );
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setLoading(true);
        setError(null);
        const f = new FormData(e.currentTarget);
        const email = String(f.get("email")).trim();
        if (mode === "link") {
          const { error } = await authClient.signIn.magicLink({ email, callbackURL: next, newUserCallbackURL: next, errorCallbackURL: "/login?link=expired" });
          setLoading(false);
          if (error) return setError(error.status === 429 ? "Too many links asked for. Try again in a few minutes." : error.message ?? "We couldn't send the link. Try again.");
          track("magic_link_requested");
          return setSentTo(email);
        }
        const { error } = await authClient.signIn.email({ email, password: String(f.get("password")), rememberMe: true });
        setLoading(false);
        if (error) return setError(error.status === 429 ? "Too many tries. Wait a minute and try again." : error.message ?? "Those details don't match an account.");
        track("user_signed_in", { method: "password" });
        router.push(next);
        router.refresh();
      }}
    >
      <Field label="Email" type="email" name="email" autoComplete="email" />
      {mode === "password" && <Field label="Password" type="password" name="password" autoComplete="current-password" />}
      <div className="flex items-center justify-between gap-3">
        <button type="button" onClick={() => { setMode(mode === "password" ? "link" : "password"); setError(null); }} className="text-[13px] text-[#8db2ff] transition-colors hover:text-white">
          {mode === "password" ? "Email me a sign-in link instead" : "Use my password instead"}
        </button>
        {mode === "password" && <Link href="/forgot-password" className="text-[13px] text-white/45 transition-colors hover:text-white">Forgot password?</Link>}
      </div>
      <ErrorText text={error} />
      <button className="btn btn-brand group h-[52px] w-full rounded-[12px] text-[15px]" disabled={loading}>
        {loading ? <Loader2 className="animate-spin" size={18} /> : null} {mode === "password" ? "Sign in" : "Send sign-in link"} {!loading && <ArrowRight size={17} className="transition-transform duration-300 group-hover:translate-x-1" />}
      </button>
    </form>
  );
}

export function SignupForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safePath(params.get("next"));
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setLoading(true);
        setError(null);
        const f = new FormData(e.currentTarget);
        const { error } = await authClient.signUp.email({ name: String(f.get("name")), email: String(f.get("email")).trim(), password: String(f.get("password")), callbackURL: "/account?verified=1" });
        if (error) {
          setLoading(false);
          return setError(error.status === 429 ? "Too many sign-ups from here. Try again later." : error.message ?? "We couldn't create your account.");
        }
        const invite = String(f.get("invite") || "").trim();
        if (invite) await fetch("/api/referral", { method: "POST", body: JSON.stringify({ code: invite }), headers: { "content-type": "application/json" } });
        track("user_signed_up", { referralApplied: Boolean(invite) });
        router.push(next);
        router.refresh();
      }}
    >
      <Field label="Name" name="name" autoComplete="name" />
      <Field label="Email" type="email" name="email" autoComplete="email" />
      <Field label="Password" type="password" name="password" autoComplete="new-password" />
      <Field label="Invite code (optional)" name="invite" required={false} defaultValue={params.get("ref") ?? ""} />
      <ErrorText text={error} />
      <button className="btn btn-brand group h-[52px] w-full rounded-[12px] text-[15px]" disabled={loading}>
        {loading ? <Loader2 className="animate-spin" size={18} /> : null} Create account {!loading && <ArrowRight size={17} className="transition-transform duration-300 group-hover:translate-x-1" />}
      </button>
    </form>
  );
}

export function ForgotForm() {
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  if (sent)
    return (
      <div className="hairline rounded-[16px] p-6 text-center">
        <p className="font-semibold">Check your inbox</p>
        <p className="mt-2 text-sm text-mute">If an account exists for that email, a reset link is on its way. It expires in one hour.</p>
      </div>
    );
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setLoading(true);
        const f = new FormData(e.currentTarget);
        await authClient.requestPasswordReset({ email: String(f.get("email")), redirectTo: "/reset-password" });
        setLoading(false);
        setSent(true);
      }}
    >
      <Field label="Email" type="email" name="email" autoComplete="email" />
      <button className="btn btn-brand group h-[52px] w-full rounded-[12px] text-[15px]" disabled={loading}>
        {loading ? <Loader2 className="animate-spin" size={18} /> : null} Send reset link {!loading && <ArrowRight size={17} className="transition-transform duration-300 group-hover:translate-x-1" />}
      </button>
    </form>
  );
}

export function ResetForm() {
  const router = useRouter();
  const token = useSearchParams().get("token");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  if (!token) return <ErrorText text="This reset link is missing or has expired. Ask for a new one." />;
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        if (f.get("password") !== f.get("confirm")) return setError("Passwords don't match.");
        setLoading(true);
        const { error } = await authClient.resetPassword({ newPassword: String(f.get("password")), token });
        setLoading(false);
        if (error) return setError(error.message ?? "This link has expired. Ask for a new one.");
        router.push("/login?reset=1");
      }}
    >
      <Field label="New password" type="password" name="password" autoComplete="new-password" />
      <Field label="Confirm password" type="password" name="confirm" autoComplete="new-password" />
      <ErrorText text={error} />
      <button className="btn btn-brand group h-[52px] w-full rounded-[12px] text-[15px]" disabled={loading}>
        {loading ? <Loader2 className="animate-spin" size={18} /> : null} Save new password {!loading && <ArrowRight size={17} className="transition-transform duration-300 group-hover:translate-x-1" />}
      </button>
    </form>
  );
}

/** Shown on the account page until the email is confirmed. */
export function VerifyEmailBanner({ email }: { email: string }) {
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  return (
    <div className="flex flex-col gap-3 rounded-[16px] border border-warn/30 bg-warn/[0.08] px-5 py-4 text-sm sm:flex-row sm:items-center sm:justify-between">
      <p className="text-white/80">Confirm your email so you can always get back into your account. We sent a link to <span className="text-white">{email}</span>.</p>
      <button
        type="button"
        disabled={state === "sending" || state === "sent"}
        onClick={async () => {
          setState("sending");
          const { error } = await authClient.sendVerificationEmail({ email, callbackURL: "/account?verified=1" });
          setState(error ? "error" : "sent");
        }}
        className="btn btn-glass btn-sm shrink-0"
      >
        {state === "sending" ? "Sending…" : state === "sent" ? "Link sent" : state === "error" ? "Try again later" : "Send a new link"}
      </button>
    </div>
  );
}
