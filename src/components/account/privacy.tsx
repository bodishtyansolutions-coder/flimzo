"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { Download } from "@/components/icons";
import { deleteAccount } from "@/lib/account";
import { openCookieSettings } from "@/lib/consent";
import { Section } from "./ui";

export function PrivacyForms() {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <>
      <Section title="Your data" desc="Download a copy of everything Flimza holds about you: profile, watch history, purchases, coins, comments and settings.">
        {/* a file download from an API route, so a plain link */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/api/account/export" className="btn btn-glass btn-sm gap-2"><Download size={16} /> Download my data</a>
      </Section>
      <Section title="Cookies and tracking" desc="We only use analytics if you allow it, and we honour Global Privacy Control.">
        <div className="flex flex-wrap gap-2">
          <button onClick={openCookieSettings} className="btn btn-glass btn-sm">Cookie settings</button>
          <Link href="/privacy" className="btn btn-glass btn-sm">Privacy policy</Link>
          <Link href="/cookies" className="btn btn-glass btn-sm">Cookie policy</Link>
        </div>
      </Section>
      <Section title="Delete account" desc="Permanently deletes your account, watch history, coins, unlocks and comments. Active subscriptions are cancelled. This can't be undone.">
        {!open ? (
          <button onClick={() => setOpen(true)} className="btn btn-sm bg-white/[0.06] text-bad hover:bg-white/10">Delete my account</button>
        ) : (
          <form
            className="flex flex-wrap items-end gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              setErr(null);
              start(async () => {
                const r = await deleteAccount(text);
                // full reload so every cached signed-in view is dropped
                // eslint-disable-next-line @next/next/no-location-assign-relative-destination
                if (r.ok) window.location.href = "/?deleted=1";
                else setErr(r.error);
              });
            }}
          >
            <label className="block">
              <span className="text-sm text-white/50">Type DELETE to confirm</span>
              <input value={text} onChange={(e) => setText(e.target.value)} className="input-line mt-2 w-52" autoComplete="off" />
            </label>
            <button disabled={pending || text.trim().toUpperCase() !== "DELETE"} className="btn h-12 bg-[#e5484d] px-5 font-semibold text-white disabled:opacity-40">Delete forever</button>
            <button type="button" onClick={() => setOpen(false)} className="btn btn-glass h-12">Cancel</button>
            {err && <p className="w-full text-sm text-bad">{err}</p>}
          </form>
        )}
      </Section>
    </>
  );
}
