"use client";
import { useState } from "react";
import { Loader2, Check } from "@/components/icons";

export function ContactForm({ name, email }: { name?: string; email?: string }) {
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [err, setErr] = useState<string | null>(null);
  if (state === "sent")
    return (
      <p className="mt-5 flex items-center gap-2 rounded-xl bg-good/10 px-4 py-3 text-sm text-good">
        <Check size={16} /> Thanks, we got your message and will reply by email.
      </p>
    );
  return (
    <form
      className="mt-5 space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setErr(null);
        setState("sending");
        const f = Object.fromEntries(new FormData(e.currentTarget));
        const r = await fetch("/api/support", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "form", ...f }) });
        if (!r.ok) {
          setErr((await r.json()).error ?? "Something went wrong");
          setState("idle");
        } else setState("sent");
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <input name="name" defaultValue={name} placeholder="Your name" className="input" />
        <input name="email" type="email" required defaultValue={email} placeholder="Email" className="input" />
      </div>
      <select name="subject" className="input" defaultValue="Question">
        <option>Question</option>
        <option>Billing or refund</option>
        <option>Playback problem</option>
        <option>Account</option>
        <option>Report content</option>
        <option>Partnership or press</option>
      </select>
      <textarea name="message" required rows={4} placeholder="How can we help?" className="input" />
      {err && <p className="text-sm text-bad">{err}</p>}
      <button disabled={state === "sending"} className="btn btn-brand w-full">
        {state === "sending" && <Loader2 size={16} className="animate-spin" />} Send message
      </button>
    </form>
  );
}
