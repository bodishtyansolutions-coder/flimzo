"use client";
import { useActionState } from "react";
import { signIn } from "@/lib/actions";

export function SignInForm({ first, needsCode }: { first: boolean; needsCode: boolean }) {
  const [error, action, busy] = useActionState(signIn, null);
  return (
    <form action={action} className="mt-6 space-y-4">
      {needsCode && (
        <label className="block"><span className="label">Setup code</span><input name="code" type="password" required autoComplete="off" className="field" /></label>
      )}
      <label className="block"><span className="label">Password</span><input name="password" type="password" required autoFocus minLength={first ? 10 : 1} autoComplete={first ? "new-password" : "current-password"} className="field" /></label>
      <button className="btn btn-main w-full" disabled={busy}>{first ? "Create password" : "Sign in"}</button>
      <p role="alert" className="min-h-5 text-bad">{error}</p>
    </form>
  );
}
