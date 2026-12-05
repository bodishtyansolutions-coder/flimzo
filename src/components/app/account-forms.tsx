"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LogOut, Check } from "@/components/icons";
import { authClient } from "@/lib/auth-client";
import { resetIdentity } from "@/components/analytics";
import { updateProfile } from "@/lib/actions";

export function AccountForms({ name }: { name: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [saved, setSaved] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  return (
    <>
      <section className="card mt-6 p-6">
        <h2 className="font-semibold">Profile</h2>
        <form
          className="mt-4 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const n = String(new FormData(e.currentTarget).get("name"));
            start(async () => {
              const r = await updateProfile(n);
              setSaved(r.ok ? "name" : null);
              router.refresh();
            });
          }}
        >
          <input name="name" defaultValue={name} className="input" />
          <button disabled={pending} className="btn btn-primary h-12 shrink-0">{saved === "name" ? <Check size={16} /> : "Save"}</button>
        </form>
      </section>
      <section className="card mt-6 p-6">
        <h2 className="font-semibold">Password</h2>
        <form
          className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto]"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            setErr(null);
            const { error } = await authClient.changePassword({ currentPassword: String(f.get("current")), newPassword: String(f.get("next")), revokeOtherSessions: true });
            if (error) setErr(error.message ?? "Couldn't change password");
            else {
              setSaved("pw");
              (e.target as HTMLFormElement).reset();
            }
          }}
        >
          <input name="current" type="password" placeholder="Current password" className="input" required />
          <input name="next" type="password" placeholder="New password" minLength={8} className="input" required />
          <button className="btn btn-glass h-12">{saved === "pw" ? <Check size={16} /> : "Update"}</button>
        </form>
        {err && <p className="mt-2 text-sm text-bad">{err}</p>}
      </section>
      <button
        onClick={async () => {
          const { error } = await authClient.signOut();
          if (!error) resetIdentity();
          router.push("/");
          router.refresh();
        }}
        className="btn btn-glass mt-6 w-full"
      >
        <LogOut size={16} /> Sign out
      </button>
    </>
  );
}
