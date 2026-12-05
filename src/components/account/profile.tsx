"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { savePref, updateProfile } from "@/lib/actions";
import { AVATARS } from "@/lib/avatar";
import { Avatar } from "../social/avatar";
import { Saved } from "./ui";
import { cn } from "@/lib/utils";

export function ProfileCard({ name, email, avatar, since }: { name: string; email: string; avatar: string; since: string }) {
  const router = useRouter();
  const [color, setColor] = useState(avatar);
  const [val, setVal] = useState(name);
  const [saved, setSaved] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const flash = () => {
    setSaved(true);
    setTimeout(() => setSaved(false), 1600);
  };
  return (
    <section className="card p-6 sm:p-7">
      <div className="flex flex-wrap items-center gap-5">
        <Avatar name={val || name} color={color} size={72} className="shadow-[0_20px_60px_-20px_rgba(0,87,255,0.8)]" />
        <div className="min-w-0">
          <p className="truncate text-2xl font-semibold tracking-[-0.03em]">{name}</p>
          <p className="mt-1 truncate text-sm text-white/50">{email} · member since {since}</p>
        </div>
      </div>
      <div className="mt-6 grid gap-6 sm:grid-cols-2">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setErr(null);
            start(async () => {
              const r = await updateProfile(val);
              if (r.ok) {
                flash();
                router.refresh();
              } else setErr(r.error);
            });
          }}
        >
          <label className="text-sm text-white/50" htmlFor="pname">Display name</label>
          <div className="mt-2 flex gap-2">
            <input id="pname" value={val} onChange={(e) => setVal(e.target.value)} maxLength={60} className="input-line" />
            <button disabled={pending || !val.trim() || val === name} className="btn btn-brand h-12 shrink-0 px-5">Save</button>
          </div>
          {err && <p className="mt-2 text-sm text-bad">{err}</p>}
        </form>
        <div>
          <p className="flex items-center justify-between text-sm text-white/50">Avatar color <Saved show={saved} /></p>
          <div className="mt-3 flex flex-wrap gap-2.5">
            {Object.keys(AVATARS).map((k) => (
              <button
                key={k}
                aria-label={k}
                aria-pressed={color === k}
                onClick={async () => {
                  setColor(k);
                  const r = await savePref("avatar", k);
                  if (r.ok) {
                    flash();
                    router.refresh();
                  }
                }}
                className={cn("size-9 rounded-full ring-offset-2 ring-offset-black transition", color === k ? "ring-2 ring-white" : "hover:scale-110")}
                style={{ background: AVATARS[k] }}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
