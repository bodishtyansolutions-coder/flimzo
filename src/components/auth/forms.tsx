"use client";
import Link from "next/link";
import { safePath } from "@/lib/utils";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { motion } from "motion/react";
import { ArrowRight, Eye, EyeOff, Loader2 } from "@/components/icons";
import { authClient } from "@/lib/auth-client";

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
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setLoading(true);
        setError(null);
        const f = new FormData(e.currentTarget);
        const { error } = await authClient.signIn.email({ email: String(f.get("email")), password: String(f.get("password")), rememberMe: true });
        setLoading(false);
        if (error) return setError(error.message ?? "Those details don't match an account.");
        router.push(next);
        router.refresh();
      }}
    >
      <Field label="Email" type="email" name="email" autoComplete="email" />
      <Field label="Password" type="password" name="password" autoComplete="current-password" />
      <div className="flex justify-end">
        <Link href="/forgot-password" className="text-[13px] text-white/45 transition-colors hover:text-white">Forgot password?</Link>
      </div>
      <ErrorText text={error} />
      <button className="btn btn-brand group h-[52px] w-full rounded-[12px] text-[15px]" disabled={loading}>
        {loading ? <Loader2 className="animate-spin" size={18} /> : null} Sign in {!loading && <ArrowRight size={17} className="transition-transform duration-300 group-hover:translate-x-1" />}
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
        const { error } = await authClient.signUp.email({ name: String(f.get("name")), email: String(f.get("email")), password: String(f.get("password")) });
        if (error) {
          setLoading(false);
          return setError(error.message ?? "We couldn't create your account.");
        }
        const invite = String(f.get("invite") || "").trim();
        if (invite) await fetch("/api/referral", { method: "POST", body: JSON.stringify({ code: invite }), headers: { "content-type": "application/json" } });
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
