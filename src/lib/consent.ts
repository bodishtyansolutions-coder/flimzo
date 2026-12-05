/** Cookie consent stored in a first-party cookie for 12 months. Client-side only. */
export type Consent = { v: 1; analytics: boolean; marketing: boolean; at: string };
const NAME = "flz_consent";

export function readConsent(): Consent | null {
  if (typeof document === "undefined") return null;
  const m = document.cookie.match(/(?:^|; )flz_consent=([^;]*)/);
  if (!m) return null;
  try {
    const c = JSON.parse(decodeURIComponent(m[1]));
    return c?.v === 1 ? c : null;
  } catch {
    return null;
  }
}

export function writeConsent(c: { analytics: boolean; marketing: boolean }) {
  const value: Consent = { v: 1, ...c, at: new Date().toISOString() };
  const secure = location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${NAME}=${encodeURIComponent(JSON.stringify(value))}; Path=/; Max-Age=${60 * 60 * 24 * 365}; SameSite=Lax${secure}`;
  if (!c.analytics) {
    try {
      localStorage.removeItem("flz_anon");
    } catch {}
  }
  window.dispatchEvent(new CustomEvent("flimza:consent", { detail: value }));
}

/** Browser privacy signals (Global Privacy Control, Do Not Track). */
export function privacySignal() {
  if (typeof navigator === "undefined") return false;
  const n = navigator as Navigator & { globalPrivacyControl?: boolean };
  return n.globalPrivacyControl === true || n.doNotTrack === "1";
}

export function analyticsAllowed() {
  return !privacySignal() && !!readConsent()?.analytics;
}

export function openCookieSettings() {
  window.dispatchEvent(new Event("flimza:cookies"));
}
