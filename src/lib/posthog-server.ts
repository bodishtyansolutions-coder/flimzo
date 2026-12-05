import "server-only";
import { PostHog } from "posthog-node";

let client: PostHog | null = null;
let warnedAboutMissingToken = false;

export function getPostHogServerClient() {
  const token = process.env.NEXT_PUBLIC_POSTHOG_KEY?.trim();
  if (!token) {
    if (!warnedAboutMissingToken && process.env.NODE_ENV !== "production") {
      warnedAboutMissingToken = true;
      console.warn(
        "NEXT_PUBLIC_POSTHOG_KEY variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once NEXT_PUBLIC_POSTHOG_KEY is configured",
      );
    }
    return null;
  }

  if (!client) {
    const host = process.env.NEXT_PUBLIC_POSTHOG_HOST?.trim();
    client = new PostHog(token, {
      ...(host ? { host } : {}),
      flushAt: 1,
      flushInterval: 0,
      requestTimeout: 2000,
      captureAiRequestTimeoutMs: 2000,
      fetchRetryCount: 0,
      privacyMode: false,
      enableExceptionAutocapture: true,
    });
  }

  return client;
}
