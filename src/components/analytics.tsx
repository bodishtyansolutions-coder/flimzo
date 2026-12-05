"use client";
import { Suspense, useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import posthog from "posthog-js";
import { authClient } from "@/lib/auth-client";
import { analyticsAllowed } from "@/lib/consent";

const KEY = process.env.NEXT_PUBLIC_POSTHOG_KEY;

/** Analytics run only with consent, and never with a GPC/DNT signal. */
function optedOut() {
  return !analyticsAllowed();
}

function anonId() {
  if (typeof window === "undefined") return "";
  let id = localStorage.getItem("flz_anon");
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem("flz_anon", id);
  }
  return id;
}

/** Track an event to PostHog (if configured) and to Flimza's own analytics. */
export function track(name: string, props: Record<string, unknown> = {}) {
  if (optedOut()) return;
  if (KEY) posthog.capture(name, props);
  const body = JSON.stringify({ name, props, path: location.pathname, anonId: anonId() });
  if (navigator.sendBeacon) navigator.sendBeacon("/api/events", new Blob([body], { type: "application/json" }));
  else fetch("/api/events", { method: "POST", body, keepalive: true, headers: { "content-type": "application/json" } });
}

export function identify(id: string, traits: Record<string, unknown>) {
  if (KEY) posthog.identify(id, traits);
}

/** Clear the browser identity after a successful sign-out. */
export function resetIdentity() {
  if (KEY) posthog.reset();
}

function Identity() {
  const { data: session } = authClient.useSession();
  const identifiedUserId = useRef<string | null>(null);
  const user = session?.user;

  useEffect(() => {
    const syncIdentity = () => {
      if (!analyticsAllowed()) return;
      if (!user?.id) {
        if (identifiedUserId.current) resetIdentity();
        identifiedUserId.current = null;
        return;
      }

      if (identifiedUserId.current && identifiedUserId.current !== user.id) resetIdentity();
      identify(user.id, { email: user.email, name: user.name });
      identifiedUserId.current = user.id;
    };

    syncIdentity();
    window.addEventListener("flimza:consent", syncIdentity);
    return () => window.removeEventListener("flimza:consent", syncIdentity);
  }, [user?.email, user?.id, user?.name]);

  return null;
}

function PageViews() {
  const pathname = usePathname();
  const search = useSearchParams();
  useEffect(() => {
    const on = () => {
      if (analyticsAllowed()) {
        if (KEY) posthog.opt_in_capturing();
        track("$pageview", { search: location.search.slice(1) });
      } else if (KEY) {
        posthog.opt_out_capturing();
      }
    };

    if (analyticsAllowed()) {
      if (KEY) posthog.opt_in_capturing();
    } else if (KEY) {
      posthog.opt_out_capturing();
    }

    window.addEventListener("flimza:consent", on);
    return () => window.removeEventListener("flimza:consent", on);
  }, []);
  useEffect(() => {
    track("$pageview", { search: search.toString() });
  }, [pathname, search]);
  return null;
}

export function Analytics() {
  return (
    <Suspense fallback={null}>
      <PageViews />
      <Identity />
    </Suspense>
  );
}
