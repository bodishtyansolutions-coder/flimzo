"use client";
import { authClient } from "@/lib/auth-client";

export function SocialButtons({ google, apple, next }: { google: boolean; apple: boolean; next: string }) {
  if (!google && !apple) return null;
  return (
    <div className="space-y-2.5">
      {google && (
        <button type="button" onClick={() => authClient.signIn.social({ provider: "google", callbackURL: next })} className="btn hairline h-[52px] w-full rounded-[12px] bg-white/[0.03] hover:bg-white/[0.07]">
          <svg viewBox="0 0 24 24" className="size-5"><path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.3-1.6 3.9-5.5 3.9-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.3 14.6 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z"/></svg>
          Continue with Google
        </button>
      )}
      {apple && (
        <button type="button" onClick={() => authClient.signIn.social({ provider: "apple", callbackURL: next })} className="btn btn-primary h-[52px] w-full rounded-[12px]">
          <svg viewBox="0 0 24 24" className="size-5" fill="currentColor"><path d="M16.4 12.6c0-2.6 2.1-3.8 2.2-3.9-1.2-1.8-3.1-2-3.7-2-1.6-.2-3.1.9-3.9.9-.8 0-2.1-.9-3.4-.9-1.8 0-3.4 1-4.3 2.6-1.8 3.2-.5 7.9 1.3 10.5.9 1.3 1.9 2.7 3.2 2.6 1.3-.1 1.8-.8 3.3-.8s2 .8 3.4.8c1.4 0 2.3-1.3 3.1-2.6 1-1.5 1.4-2.9 1.4-3-.1 0-2.6-1-2.6-4.2zM13.9 4.9c.7-.9 1.2-2 1.1-3.2-1 0-2.3.7-3 1.6-.7.8-1.2 2-1.1 3.1 1.1.1 2.3-.6 3-1.5z"/></svg>
          Continue with Apple
        </button>
      )}
      <div className="flex items-center gap-3 py-4 font-mono text-[11px] uppercase tracking-[0.14em] text-white/35">
        <span className="h-px flex-1 bg-white/8" /> or <span className="h-px flex-1 bg-white/8" />
      </div>
    </div>
  );
}
