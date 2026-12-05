import posthog from "posthog-js";

const rawToken = process.env.NEXT_PUBLIC_POSTHOG_KEY;
const token = rawToken?.trim();
const host = process.env.NEXT_PUBLIC_POSTHOG_HOST?.trim();

if (token) {
  posthog.init(token, {
    ...(host ? { api_host: host } : {}),
    capture_pageview: false,
    capture_pageleave: true,
    person_profiles: "identified_only",
    session_recording: { maskAllInputs: true },
    defaults: "2026-08-30",
    capture_exceptions: true,
    debug: process.env.NODE_ENV === "development",
  });

  // Consent is managed by the shared Analytics component.
  posthog.opt_out_capturing();
} else if (process.env.NODE_ENV === "development") {
  console.error(
    "NEXT_PUBLIC_POSTHOG_KEY variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once NEXT_PUBLIC_POSTHOG_KEY is configured"
  );
}
