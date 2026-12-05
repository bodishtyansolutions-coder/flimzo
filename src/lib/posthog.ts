import "server-only";
import { env } from "./env";

/** Runs a HogQL query against PostHog when a personal API key is set. */
export async function hogql(query: string): Promise<{ columns: string[]; results: unknown[][] } | null> {
  if (!env.posthogPersonalKey || !env.posthogProjectId) return null;
  const host = env.posthogHost.replace(".i.posthog.com", ".posthog.com");
  try {
    const r = await fetch(`${host}/api/projects/${env.posthogProjectId}/query/`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${env.posthogPersonalKey}` },
      body: JSON.stringify({ query: { kind: "HogQLQuery", query } }),
      next: { revalidate: 300 },
    });
    if (!r.ok) return null;
    const j = await r.json();
    return { columns: j.columns ?? [], results: j.results ?? [] };
  } catch {
    return null;
  }
}

export function posthogAppUrl() {
  if (!env.posthogProjectId) return "https://us.posthog.com";
  return `${env.posthogHost.replace(".i.posthog.com", ".posthog.com")}/project/${env.posthogProjectId}`;
}
