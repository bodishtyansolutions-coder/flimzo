"use client";
import { useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import posthog from "posthog-js";
import { analyticsAllowed } from "@/lib/consent";

const KEY = process.env.NEXT_PUBLIC_POSTHOG_KEY;
const HOST = process.env.NEXT_PUBLIC_POSTHOG_HOST ?? "https://us.i.posthog.com";
let started = false;

/** Analytics run only with consent, and never with a GPC/DNT signal. */
function optedOut() {
  return !analyticsAllowed();
}

function startPosthog() {
  if (!KEY || started || optedOut()) return;
  posthog.init(KEY, {
    api_host: HOST,
    defaults: "2026-08-30",
    // PostHog records the first page and every App Router navigation itself
    capture_pageview: "history_change",
    capture_pageleave: true,
    person_profiles: "identified_only",
    session_recording: { maskAllInputs: true },
  });
  started = true;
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
  // pageviews reach PostHog through capture_pageview; only Flimza's own analytics needs them here
  if (KEY && started && name !== "$pageview") posthog.capture(name, props);
  const body = JSON.stringify({ name, props, path: location.pathname, anonId: anonId() });
  if (navigator.sendBeacon) navigator.sendBeacon("/api/events", new Blob([body], { type: "application/json" }));
  else fetch("/api/events", { method: "POST", body, keepalive: true, headers: { "content-type": "application/json" } });
}

export function identify(id: string, traits: Record<string, unknown>) {
  if (KEY && started) posthog.identify(id, traits);
}

function PageViews() {
  const pathname = usePathname();
  const search = useSearchParams();
  useEffect(() => {
    startPosthog();
    const on = () => {
      if (analyticsAllowed()) {
        startPosthog();
        if (KEY && started) posthog.opt_in_capturing();
        track("$pageview", { search: location.search.slice(1) });
      } else if (KEY && started) posthog.opt_out_capturing();
    };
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
    </Suspense>
  );
}
