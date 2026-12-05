"use client";
import { useCallback, useEffect, useState } from "react";
import { Laptop, Smartphone, Check } from "@/components/icons";
import { authClient } from "@/lib/auth-client";
import { Section } from "./ui";
import { timeAgo } from "@/lib/utils";

type Sess = { id: string; token: string; userAgent?: string | null; ipAddress?: string | null; createdAt: Date; updatedAt: Date };

function device(ua?: string | null) {
  const u = ua ?? "";
  const os = /iPhone|iPad/.test(u) ? "iPhone or iPad" : /Android/.test(u) ? "Android" : /Mac OS X/.test(u) ? "Mac" : /Windows/.test(u) ? "Windows" : /Linux/.test(u) ? "Linux" : "Unknown device";
  const br = /Edg\//.test(u) ? "Edge" : /Chrome\//.test(u) ? "Chrome" : /Firefox\//.test(u) ? "Firefox" : /Safari\//.test(u) ? "Safari" : /Flimzo/.test(u) ? "Flimzo app" : "Browser";
  return { label: `${br} on ${os}`, mobile: /iPhone|Android|Mobile/.test(u) };
}

export function SecurityForms({ currentToken }: { currentToken: string | null }) {
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [list, setList] = useState<Sess[] | null>(null);
  const load = useCallback(() => authClient.listSessions().then((r) => setList((r.data as Sess[] | null) ?? [])), []);
  useEffect(() => {
    load();
  }, [load]);
  return (
    <>
      <Section title="Password" desc="Changing it signs you out everywhere else.">
        <form
          className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const f = new FormData(form);
            setErr(null);
            setOk(false);
            const { error } = await authClient.changePassword({ currentPassword: String(f.get("current")), newPassword: String(f.get("next")), revokeOtherSessions: true });
            if (error) setErr(error.message ?? "Couldn't change your password");
            else {
              setOk(true);
              form.reset();
              load();
            }
          }}
        >
          <label className="block"><span className="text-sm text-white/50">Current password</span><input name="current" type="password" autoComplete="current-password" className="input-line mt-2" required /></label>
          <label className="block"><span className="text-sm text-white/50">New password</span><input name="next" type="password" autoComplete="new-password" minLength={8} className="input-line mt-2" required /></label>
          <button className="btn btn-brand h-12 px-6">{ok ? <Check size={16} /> : "Update"}</button>
        </form>
        {err && <p className="mt-3 text-sm text-bad">{err}</p>}
        {ok && <p className="mt-3 text-sm text-good">Password updated. Other devices were signed out.</p>}
      </Section>

      <Section title="Where you're signed in" desc="Sign out of any device you don't recognise.">
        {list === null && <div className="skeleton h-14 rounded-xl" />}
        <div className="-my-3 divide-y divide-white/[0.06]">
          {list?.map((s) => {
            const d = device(s.userAgent);
            const me = s.token === currentToken;
            return (
              <div key={s.id} className="flex items-center gap-4 py-3.5">
                <span className="grid size-10 place-items-center rounded-full bg-white/[0.06] text-white/70">{d.mobile ? <Smartphone size={18} /> : <Laptop size={18} />}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-medium">{d.label} {me && <span className="ml-1.5 rounded bg-good/15 px-1.5 py-px text-[11px] font-semibold text-good">This device</span>}</p>
                  <p className="truncate text-xs text-white/50">{s.ipAddress ? `${s.ipAddress} · ` : ""}active {timeAgo(s.updatedAt)}</p>
                </div>
                {!me && (
                  <button
                    onClick={async () => {
                      await authClient.revokeSession({ token: s.token });
                      load();
                    }}
                    className="text-sm font-medium text-white/60 hover:text-white"
                  >
                    Sign out
                  </button>
                )}
              </div>
            );
          })}
        </div>
        {list && list.length > 1 && (
          <button
            onClick={async () => {
              await authClient.revokeOtherSessions();
              load();
            }}
            className="btn btn-glass btn-sm mt-5"
          >
            Sign out of all other devices
          </button>
        )}
      </Section>
    </>
  );
}
